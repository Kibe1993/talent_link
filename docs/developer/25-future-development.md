# Future development

Do these in an order that keeps one source of truth.

1. Verify M-Pesa callback amounts against the stored payment before `activate`. The route currently keys off `CheckoutRequestID` only.
2. Decide whether Clerk `unsafeMetadata.role` is acceptable. If not, set the role in a server action after signup and stop reading metadata.
3. Move marketplace documents into PostgreSQL with Goose and sqlc, then delete the JSON writer. Keep `canRevealPrivate` and `subscriptionIsActive` as the rules.
4. Put uploads in object storage with the same resume check in front of the signed URL. Do not issue a public URL for resumes.
5. Add PayPal Subscriptions or an M-Pesa standing order only if you want automatic renewal. Until then, the manual repurchase on Packages is the product.
6. Add a hosted deploy with persistent disk, production provider hosts, and a real `SESSION_SECRET`.
7. Optional: require an active subscription before `jobs/new`. Today any employer can post.

Do not add a second login system. Do not create a parallel profile table beside `store.json` and write to both.

When a change affects a rule in this manual, update the page in the same change. The public PDF should change only when candidate or employer behavior changes, and it must stay free of file paths, SQL, and environment names.
