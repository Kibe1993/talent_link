import Link from "next/link";
import styles from "../public-info.module.css";

const questions = [
  { question: "Who can create a candidate profile?", answer: "Anyone can start a candidate account and add their professional or trade experience. You can control whether your profile appears in talent search." },
  { question: "Can employers see candidate contact details for free?", answer: "Public profile previews do not include private contact details or CV downloads. Those are available only when the employer has eligible active access." },
  { question: "How are employer packages paid?", answer: "The current model uses one-time package payments. In development, a sandbox confirmation may be shown. Production checkout is unavailable until live payment credentials and endpoints are configured." },
  { question: "Can I search jobs by location and work type?", answer: "Yes. Find Work supports keyword, category, county, and work-type filters for listings that employers have posted." },
  { question: "Are candidate profiles verified?", answer: "A profile is not automatically verified. The current platform does not yet provide a complete identity-document review workflow." },
];

export default function FAQPage() {
  return (
    <div className={styles.page}>
      <p className={styles.eyebrow}>Help and answers</p>
      <h1 className={styles.title}>Frequently asked questions</h1>
      <p className={styles.lead}>Answers based on the current Talent Link features.</p>
      <div className={styles.grid}>
        {questions.map((item) => <details className={styles.card} key={item.question}>
          <summary><h2>{item.question}</h2></summary>
          <p>{item.answer}</p>
        </details>)}
      </div>
      <div className={styles.actions}><Link href="/contact" className={styles.button}>Contact Talent Link</Link></div>
    </div>
  );
}
