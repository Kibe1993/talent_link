import Link from "next/link";
import { Disclosure } from "@/components/ui/disclosure";
import styles from "../public-info.module.css";

const faqGroups = [
  {
    heading: "Accounts and profiles",
    items: [
      {
        question: "Who can create a candidate profile?",
        answer: "Anyone can start a candidate account and add their professional or trade experience. You control whether your profile appears in talent search. Profiles can be published, hidden, or saved as a draft at any step.",
      },
      {
        question: "What happens if I don't update my profile for a long time?",
        answer: "Profiles that have not been updated for three months (90 days) are considered stale. Stale profiles are hidden from employer search until the candidate updates them. A scheduled backend check runs daily to identify and hide stale profiles, and affected candidates are notified to update their information. This ensures employers see current, active candidates.",
      },
    ],
  },
  {
    heading: "Verification and premium categories",
    items: [
      {
        question: "What do the Bronze, Silver, and Gold categories mean?",
        answer: "Premium categories represent the level of screening and verification a candidate has completed — they are not decorative badges. Bronze reflects basic identity verification. Silver and Gold require additional screening beyond basic identity, which may involve contacting former employers or referees. A category badge is only displayed when the corresponding screening has been completed and recorded by an administrator — not on payment alone.",
      },
      {
        question: "How does verification work?",
        answer: "Verification is an administrative process where Talent Link staff review a candidate's identity documents, academic certificates, professional qualifications, work history, and references to confirm authenticity. The full verification workflow is coming soon. Candidates will be able to submit documents for review and track their verification status from their dashboard.",
      },
      {
        question: "Are candidate profiles verified automatically?",
        answer: "No. A profile is not automatically verified. Verification requires administrative review of submitted documents. The current platform does not yet provide a complete identity-document review workflow — this is coming soon. Until then, verification badges are only shown when a verified status has been recorded by an administrator.",
      },
    ],
  },
  {
    heading: "Payments and access",
    items: [
      {
        question: "How are employer packages paid?",
        answer: "Talent Link uses a one-time payment model. When an employer purchases an access package, a single charge is processed — there are no automatic recurring fees, no subscription auto-renewal, and no scheduled charges. When a package expires, access ends and the employer is not automatically charged. They may purchase a new package manually at any time. In development, a sandbox confirmation may be shown. Production checkout is unavailable until live payment credentials and endpoints are configured.",
      },
      {
        question: "Can employers see candidate contact details for free?",
        answer: "Public profile previews do not include private contact details or CV downloads. Those are available only when the employer has an active access package with remaining contact unlocks. Unlocking a candidate's contact details is a one-time-per-candidate action bounded by the employer's package limit.",
      },
      {
        question: "What is a contact-unlock limit?",
        answer: "Each employer access package includes a contact-unlock limit — the number of candidate contacts an employer can unlock during the package duration. The limit can be a specific number (e.g. 10 unlocks) or unlimited. When the limit is reached, further unlock attempts are denied with a link to purchase another package. If a package expires, previously unlocked contacts are no longer accessible until a new package is purchased.",
      },
      {
        question: "Are employer payments and candidate screening payments the same?",
        answer: "No. Employer access packages and candidate screening payments are completely separate. An employer paying for access does not receive candidate screening, and a candidate paying for screening does not receive employer access. These are presented in separate sections on the pricing page and must not be mixed into one pricing system.",
      },
    ],
  },
  {
    heading: "Searching and finding work",
    items: [
      {
        question: "Can I search jobs by location and work type?",
        answer: "Yes. Find Work supports keyword, category, county, and work-type filters for listings that employers have posted. You can also browse talent by category, field, qualification, and county on the Find Talent page.",
      },
      {
        question: "What types of talent are on the platform?",
        answer: "Talent Link connects skilled professionals, artisans, informal sector workers, and job seekers with employers across Kenya. From informal laborers to PhD holders, you can find talent across all skill levels and industries.",
      },
    ],
  },
];

export default function FAQPage() {
  return (
    <div className={styles.page}>
      <p className={styles.eyebrow}>Help and answers</p>
      <h1 className={styles.title}>Frequently asked questions</h1>
      <p className={styles.lead}>Answers based on the current Talent Link features and the platform roadmap.</p>
      <div className={styles.grid}>
        {faqGroups.map((group) => (
          <section key={group.heading} className={styles.card}>
            <h2>{group.heading}</h2>
            <div className={styles.faqList}>
              {group.items.map((item) => (
                <Disclosure key={item.question} summary={item.question}>
                  <p>{item.answer}</p>
                </Disclosure>
              ))}
            </div>
          </section>
        ))}
      </div>
      <div className={styles.actions}><Link href="/contact" className={styles.button}>Contact Talent Link</Link></div>
    </div>
  );
}
