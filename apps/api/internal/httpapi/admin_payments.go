package httpapi

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"

	"github.com/go-chi/chi/v5/middleware"

	"hrassistant/api/internal/httpapi/respond"
	"hrassistant/api/internal/marketplace"
)

type adminPaymentItem struct {
	ID           string  `json:"id"`
	EmployerID   string  `json:"employerId"`
	PackageID    string  `json:"packageId"`
	Provider     string  `json:"provider"`
	ProviderRef  string  `json:"providerRef"`
	Status       string  `json:"status"`
	AmountCents  int32   `json:"amountCents"`
	Currency     string  `json:"currency"`
	PaidAt       *string `json:"paidAt"`
	CreatedAt    string  `json:"createdAt"`
	Organization string  `json:"organization"`
	PackageName  string  `json:"packageName"`
}

type revenueSummaryResponse struct {
	TotalRevenueCents int64 `json:"totalRevenueCents"`
	TransactionCount  int64 `json:"transactionCount"`
	RefundTotalCents  int64 `json:"refundTotalCents"`
}

type paymentsListResponse struct {
	Items          []adminPaymentItem     `json:"items"`
	Page           int                    `json:"page"`
	PageSize       int                    `json:"pageSize"`
	Total          int64                  `json:"total"`
	RevenueSummary revenueSummaryResponse `json:"revenueSummary"`
}

type refundRequest struct {
	Reason string `json:"reason"`
}

func (h *adminHandler) listPayments(w http.ResponseWriter, r *http.Request) {
	pg := respond.ParseAdminPagination(r)
	statusFilter := r.URL.Query().Get("status")
	if statusFilter == "completed" {
		statusFilter = "paid"
	}

	items, total, err := h.paymentsSvc.ListPayments(r.Context(), statusFilter, int32(pg.PageSize), int32(pg.Offset()))
	if err != nil {
		slog.Error("admin.payments.list", "err", err, "request_id", middleware.GetReqID(r.Context()))
		respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "Could not list payments.")
		return
	}
	revenue, err := h.paymentsSvc.GetRevenueSummary(r.Context())
	if err != nil {
		slog.Error("admin.payments.revenue", "err", err, "request_id", middleware.GetReqID(r.Context()))
		respond.Error(w, http.StatusServiceUnavailable, "database_unavailable", "Database unavailable", "Could not retrieve revenue summary.")
		return
	}
	slog.Info("admin.payments.list", "page", pg.Page, "total", total, "request_id", middleware.GetReqID(r.Context()))
	result := make([]adminPaymentItem, 0, len(items))
	for _, item := range items {
		var paidAt *string
		if item.PaidAt != nil {
			t := item.PaidAt.Format("2006-01-02T15:04:05Z")
			paidAt = &t
		}
		result = append(result, adminPaymentItem{
			ID:           item.ID.String(),
			EmployerID:   item.EmployerID.String(),
			PackageID:    item.PackageID.String(),
			Provider:     item.Provider,
			ProviderRef:  item.ProviderRef,
			Status:       item.Status,
			AmountCents:  item.AmountCents,
			Currency:     item.Currency,
			PaidAt:       paidAt,
			CreatedAt:    item.CreatedAt.Format("2006-01-02T15:04:05Z"),
			Organization: item.Organization,
			PackageName:  item.PackageName,
		})
	}
	respond.JSON(w, http.StatusOK, paymentsListResponse{
		Items:    result,
		Page:     pg.Page,
		PageSize: pg.PageSize,
		Total:    total,
		RevenueSummary: revenueSummaryResponse{
			TotalRevenueCents: revenue.TotalRevenueCents,
			TransactionCount:  revenue.TransactionCount,
			RefundTotalCents:  revenue.RefundTotalCents,
		},
	})
}

func (h *adminHandler) refundPayment(w http.ResponseWriter, r *http.Request) {
	id, ok := respond.ParseUUIDParam(r, "id")
	if !ok {
		respond.InvalidID(w, "Payment ID must be a valid UUID.")
		return
	}
	adminID, ok := adminIDFromContext(r)
	if !ok {
		respond.Error(w, http.StatusUnauthorized, "unauthorized", "Unauthorized", "Admin identity required.")
		return
	}
	var req refundRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respond.InvalidBody(w, "Request body must be valid JSON.")
		return
	}
	if req.Reason == "" {
		respond.Error(w, http.StatusBadRequest, "reason_required", "Reason required", "A reason is required for refunds.")
		return
	}

	payment, err := h.paymentsSvc.RefundPayment(r.Context(), adminID, id, req.Reason)
	if err != nil {
		switch {
		case errors.Is(err, marketplace.ErrNotRefundable):
			respond.Error(w, http.StatusConflict, "not_refundable", "Not refundable", "Payment is not in a refundable state.")
		case errors.Is(err, marketplace.ErrNotFound):
			respond.Error(w, http.StatusNotFound, "payment_not_found", "Payment not found", "No payment exists with that ID.")
		default:
			slog.Error("admin.payment.refund", "err", err, "request_id", middleware.GetReqID(r.Context()))
			respond.Error(w, http.StatusServiceUnavailable, "refund_failed", "Refund failed", "Could not process refund.")
		}
		return
	}
	slog.Info("admin.payment.refund", "payment_id", id, "amount_cents", payment.AmountCents, "request_id", middleware.GetReqID(r.Context()))
	respond.JSON(w, http.StatusOK, adminPaymentItem{
		ID:          payment.ID.String(),
		EmployerID:  payment.EmployerID.String(),
		PackageID:   payment.PackageID.String(),
		Provider:    payment.Provider,
		ProviderRef: payment.ProviderRef,
		Status:      payment.Status,
		AmountCents: payment.AmountCents,
		Currency:    payment.Currency,
		CreatedAt:   payment.CreatedAt.Format("2006-01-02T15:04:05Z"),
	})
}
