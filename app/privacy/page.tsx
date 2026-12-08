import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Privacy — Khojbin' };

export default function Privacy() {
  const support = process.env.SUPPORT_EMAIL;
  return (
    <main className="band">
      <div className="page prose">
        <h1>Privacy</h1>
        <p className="note">Plain-language summary of what this Khojbin site stores. The site owner should review it before launch.</p>
        <h2>What we store</h2>
        <ul>
          <li><b>Account:</b> your email address, plan and whether you signed in with a college email.</li>
          <li><b>Your research:</b> saved projects, folders, search history, listening alerts and Content Studio drafts. You can delete each of these yourself.</li>
          <li><b>Shared search cache:</b> the topics searched and their results, without who searched them, so repeat searches are fast and free.</li>
          <li><b>Usage counters:</b> how many searches you made today. Guests are counted by a one-way hash of their IP address, not the address itself.</li>
          <li><b>Payments:</b> order and payment IDs from Razorpay. Card and UPI details go to Razorpay, never to us.</li>
        </ul>
        <h2>Who processes data for us</h2>
        <ul>
          <li>Supabase (database and sign-in), Vercel (hosting), Razorpay (payments).</li>
          <li>DataForSEO receives the search phrases built from your topic; Anthropic receives your topic or question when you use AI estimates, AI insights, website analysis or Content Studio.</li>
          <li>Resend sends alert and invite emails, when email is switched on.</li>
        </ul>
        <h2>Website analysis and WordPress</h2>
        <p>When you analyse a website, Khojbin downloads that one public page to read its title and headings. When you publish to WordPress, your application password is used for that single request and is not stored.</p>
        <h2>Your choices</h2>
        <p>Delete projects, history, alerts and drafts at any time from their pages. To delete your account, {support ? <>email <a href={`mailto:${support}`}>{support}</a></> : 'contact the site owner'}.</p>
      </div>
    </main>
  );
}
