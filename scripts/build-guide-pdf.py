"""Build the downloadable guide. Run from the repository root."""

from pathlib import Path

from fpdf import FPDF
from fpdf.enums import XPos, YPos

OUT = Path(__file__).resolve().parents[1] / "apps" / "web" / "public" / "how-hr-assistant-works.pdf"


class Guide(FPDF):
    def header(self):
        if self.page_no() == 1:
            return
        self.set_font("Segoe", "", 9)
        self.set_text_color(92, 101, 112)
        self.cell(0, 8, "HR Assistant  |  How the app works", align="L", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        self.ln(4)
        self.set_draw_color(227, 220, 208)
        self.line(self.l_margin, self.get_y(), self.w - self.r_margin, self.get_y())
        self.ln(6)

    def footer(self):
        self.set_y(-15)
        self.set_font("Segoe", "", 9)
        self.set_text_color(92, 101, 112)
        self.cell(0, 8, f"{self.page_no()}", align="R", new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    def h1(self, text):
        self.ln(2)
        self.set_font("Segoe", "B", 16)
        self.set_text_color(26, 35, 50)
        self.multi_cell(0, 8, text, new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        self.ln(1)

    def h2(self, text):
        self.ln(3)
        self.set_font("Segoe", "B", 13)
        self.set_text_color(30, 77, 66)
        self.multi_cell(0, 7, text, new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        self.ln(1)

    def body(self, text):
        self.set_font("Segoe", "", 11)
        self.set_text_color(26, 35, 50)
        self.multi_cell(0, 6, text, new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        self.ln(1)

    def bullet(self, text):
        self.set_font("Segoe", "", 11)
        self.set_text_color(26, 35, 50)
        self.multi_cell(0, 6, f"-  {text}", new_x=XPos.LMARGIN, new_y=YPos.NEXT)


def main():
    pdf = Guide(format="A4")
    pdf.set_auto_page_break(auto=True, margin=18)
    pdf.set_margins(18, 16, 18)
    pdf.add_font("Segoe", "", r"C:\Windows\Fonts\segoeui.ttf")
    pdf.add_font("Segoe", "B", r"C:\Windows\Fonts\segoeuib.ttf")
    pdf.add_page()

    pdf.set_font("Segoe", "B", 22)
    pdf.set_text_color(26, 35, 50)
    pdf.multi_cell(0, 10, "HR Assistant", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.set_font("Segoe", "", 13)
    pdf.set_text_color(141, 78, 47)
    pdf.multi_cell(0, 7, "How the app works", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.ln(2)
    pdf.set_font("Segoe", "", 11)
    pdf.set_text_color(92, 101, 112)
    pdf.multi_cell(
        0,
        6,
        "A guide to the talent marketplace, accounts, privacy, and payments. November 2026.",
        new_x=XPos.LMARGIN,
        new_y=YPos.NEXT,
    )
    pdf.ln(3)

    pdf.h1("1. What this app is")
    pdf.body(
        "HR Assistant is a connector between people who want work and employers who want to hire them in Kenya. "
        "It is not a job board that hides every profile. Anyone can search. Phone numbers, email addresses, background text, "
        "and resumes stay closed until the viewer is allowed to see them."
    )
    pdf.body(
        "The product has two programs. The website is the marketplace people use. The Go service is the account and county "
        "service behind the dashboard. They run separately and talk over HTTP."
    )

    pdf.h1("2. The two kinds of account")
    pdf.body("Sign In and Get Started open the Clerk window on the page. You do not fill a custom password form when Clerk is configured.")
    pdf.bullet("A candidate creates a profile, uploads a photo and a resume, and can be found in search.")
    pdf.bullet("An employer searches, opens profiles, and pays for a package before private contact details open.")
    pdf.body(
        "Get Started as a candidate stores the role candidate. Get Started from an employer path, such as Packages or Post a Job, "
        "stores the role employer. A candidate who later starts as an employer is updated to employer. An employer is not turned back into a candidate on later visits."
    )
    pdf.body(
        "After Clerk finishes, the website records that person in its local marketplace store and links the Clerk user id to the record. "
        "The header then shows Account and the Clerk account button."
    )

    pdf.h1("3. Pages")
    pdf.bullet("Home. The introduction, four talent groups, reasons to use the site, testimonies, and the register call to action.")
    pdf.bullet("Hire Talent. Search by words, category, field, qualification, and county. Each result is a card. Open a card to see the profile.")
    pdf.bullet("Get Hired. The signed-in candidate edits headline, field, qualification, county, years, rate, skills, phone, email, photo, and resume.")
    pdf.bullet("Packages. Free browsing, a monthly package, and an annual package. Paid packages have PayPal and M-Pesa buttons.")
    pdf.bullet("Contact, Jobs, Testimony, Counties, and Account. Messages, job posts, reviews, the county list from the Go service, and the signed-in summary.")
    pdf.body("The page content is 80 percent of the window. It is not capped at 1200 pixels.")

    pdf.h1("4. How search works")
    pdf.body(
        "Hire Talent filters the stored profiles. Categories are Artisans, Professionals, Informal Laborers, and Side Services. "
        "Each category has its own fields, such as Electricians or Doctors. Qualifications, counties, and rate labels come from the catalog in the website, not from text typed into the browser at random."
    )
    pdf.body(
        "A search for a phone number or email address does not find anyone. Those values are kept out of the search text on purpose, so a stranger cannot look up a private contact by typing it into the box."
    )
    pdf.body("Photos on the cards are public. They are served from the photo route. Resumes are not.")

    pdf.h1("5. What a profile shows")
    pdf.body("A public visitor sees the name, headline, category, field, qualification, county, years, rate, skills, and photo.")
    pdf.body("The background, phone, email, and resume file open only in two cases:")
    pdf.bullet("The signed-in person owns that profile.")
    pdf.bullet("The signed-in person is an employer with an active package.")
    pdf.body(
        "Everyone else sees a locked panel. The resume route answers with a refusal until that rule passes. The rule lives in the server code, not in the browser, so hiding the button is not the only protection."
    )
    pdf.body("A candidate photo must be JPG, PNG, or WebP and at most 2 MB. A resume must be a PDF and at most 5 MB. The server checks the file bytes, not only the file name.")

    pdf.h1("6. Packages and payment")
    pdf.body("Browsing is free. Opening private contact details requires an employer package.")
    pdf.bullet("Monthly: KES 4,999.")
    pdf.bullet("Annual: KES 39,999.")
    pdf.body(
        "Choosing PayPal or M-Pesa creates a pending payment. The package does not turn on at that moment. It turns on only when that payment is marked paid."
    )
    pdf.body(
        "Without provider keys, checkout is a sandbox. The employer confirms on the checkout page and nothing is charged. The reference is empty or starts with sandbox-. Only the employer who started that payment can confirm it."
    )
    pdf.body(
        "With PayPal keys, the site creates a PayPal order and returns the employer to the site to capture it. The charge is an approximate US dollar amount, using the shilling price divided by 129, and at least one dollar. The default PayPal address is the sandbox API."
    )
    pdf.body(
        "With M-Pesa keys, the site sends an STK push to a Safaricom number. The phone is normalized to the 2547 form. Safaricom calls back /api/payments/mpesa. A result code of 0 marks the payment paid. Any other result marks it failed. A paid payment stays paid if a later message arrives."
    )
    pdf.body(
        "A live payment reference cannot be finished with the sandbox button. Set PAYMENTS_MODE=sandbox to force the sandbox even when keys are present. M-Pesa cannot call a localhost address unless MPESA_CALLBACK_URL is a public tunnel."
    )

    pdf.h1("7. How the software is put together")
    pdf.h2("Website")
    pdf.body(
        "The website is a Next.js application in apps/web. Pages, forms, and the marketplace rules live there. Marketplace records are a JSON file at apps/web/data/store.json. Uploaded photos and resumes sit under apps/web/data/uploads. Both are local and are not committed to Git."
    )
    pdf.body(
        "The first time the file is missing, the site seeds sample Kenyan profiles so search is not empty. Saving replaces the file by writing a temporary file, removing the old file, then renaming. That avoids a Windows limitation where a rename cannot replace a file that already exists."
    )
    pdf.h2("Go service")
    pdf.body(
        "The API is in apps/api. Start it with go run ./cmd/api from that folder. It listens on port 8080. /health means the process is up. /ready means PostgreSQL answered. /v1/counties returns Kenya's counties after migrations have run."
    )
    pdf.body(
        "The API reads apps/api/.env. It needs DATABASE_URL. A Neon address must be the direct host, not the host whose name contains -pooler, and it must include sslmode=require. Clerk JWT checks run when both CLERK_JWKS_URL and CLERK_ISSUER are set. The webhook signing secret must start with whsec_ or be left empty. A value that is not a signing secret stops the process."
    )
    pdf.body(
        "The dashboard page calls this API with the Clerk session. Staff and admin roles are granted in the database. The browser cannot choose them."
    )
    pdf.h2("Checks")
    pdf.body("From the repository root, npm run pipeline runs the website tests and then the Go tests. The same two jobs are in .github/workflows/pipeline.yml.")

    pdf.h1("8. How to run it")
    pdf.bullet("Website from the repo: npm run dev:web from the repository root. Open http://localhost:3000.")
    pdf.bullet("Website from the desktop copy: cd apps\\web, then npm install once, then npm run dev. If port 3000 is taken, use npm run dev -- -p 3001.")
    pdf.bullet("API: cd apps\\api, then go run ./cmd/api. The .env file must sit in apps\\api, because the process reads the file from the folder it was started in.")
    pdf.bullet("Clerk keys for the website belong in apps/web/.env.local. API keys belong in apps/api/.env. The example list is .env.example. Real values are not committed.")
    pdf.body("The footer link How the app works downloads this PDF from the website.")

    pdf.h1("9. What is stored where")
    pdf.bullet("Clerk keeps the sign-in identity: email, name, and the role saved when the account was created.")
    pdf.bullet("The website store keeps profiles, packages, payments, jobs, testimonies, and contact messages.")
    pdf.bullet("The Go database keeps users synced from Clerk for the API, roles, webhook receipts, and the 47 counties.")
    pdf.body(
        "The two stores are not one database. Paying for a package updates the website store. It does not by itself change a row in PostgreSQL. County names on the Counties page come from PostgreSQL. County names in talent search come from the website catalog."
    )

    OUT.parent.mkdir(parents=True, exist_ok=True)
    pdf.output(str(OUT))
    print(OUT)


if __name__ == "__main__":
    main()
