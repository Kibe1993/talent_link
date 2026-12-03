"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { sendMessage, type SendMessageResult } from "@/lib/marketplace/actions";
import styles from "./page.module.css";

export function ComposeFormWrapper({ candidateId }: { candidateId: string }) {
  const router = useRouter();
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SendMessageResult | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!subject.trim() || !body.trim()) {
      return;
    }
    setLoading(true);
    setResult(null);
    const res = await sendMessage(candidateId, subject.trim(), body.trim());
    setLoading(false);
    setResult(res);
    if (res.ok) {
      setSubject("");
      setBody("");
      router.refresh();
    }
  }

  return (
    <form onSubmit={handleSubmit} className={styles.composeForm}>
      <input type="hidden" name="candidateId" value={candidateId} />
      <Input
        label="Subject"
        name="subject"
        value={subject}
        onChange={(e) => setSubject(e.target.value)}
        required
        maxLength={200}
        placeholder="Enter a subject"
      />
      <Textarea
        label="Message"
        name="body"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        required
        maxLength={5000}
        placeholder="Type your message"
        rows={6}
      />
      {result && !result.ok ? (
        <div className={styles.composeError}>
          {result.code === "candidate_not_unlocked" ? (
            <p>You must unlock this candidate&apos;s contact before sending a message. <a href="/employer/pricing" className={styles.errorLink}>View pricing</a></p>
          ) : result.code === "no_active_entitlement" ? (
            <p>You need an active access package to send messages. <a href="/employer/pricing" className={styles.errorLink}>Purchase a package</a></p>
          ) : result.code === "invalid" ? (
            <p>Please check your subject and message body.</p>
          ) : (
            <p>Could not send message. Please try again later.</p>
          )}
        </div>
      ) : null}
      {result && result.ok ? (
        <p className={styles.composeSuccess}>Message sent.</p>
      ) : null}
      <Button type="submit" loading={loading} disabled={!subject.trim() || !body.trim()}>
        Send Message
      </Button>
    </form>
  );
}