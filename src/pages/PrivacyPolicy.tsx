import { Link } from "react-router-dom";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";

export default function PrivacyPolicy() {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      <main className="container mx-auto w-full max-w-4xl flex-1 space-y-8 px-4 py-10">
        <div className="space-y-3 border-b-4 border-foreground pb-6">
          <p className="text-sm font-bold uppercase text-muted-foreground">AI Learning Lab</p>
          <h1 className="text-3xl font-black uppercase">Privacy Notice</h1>
          <p className="text-sm text-muted-foreground">Last updated: December 12, 2026</p>
          <p>This notice explains what this learning application handles when you use it. It does not cover external services, including Google, YouTube, AI providers, or Navgurukul's donation website; those services have their own privacy terms.</p>
        </div>

        <section className="space-y-3">
          <h2 className="text-xl font-black">Information in the app</h2>
          <p>When you sign in, Supabase verifies your account. The application uses your account ID and email to authenticate requests and associate saved information with your account or institution.</p>
          <p>My Goal Achiever profiles and roadmaps can include profile name, relationship, name, age, gender, education, goals, strengths, challenges, schedule, support environment, constraints, and submitted practice evidence. These records are stored in the application's database and associated with your account.</p>
          <p>Public My Goal Achiever accounts are currently limited to adult learners aged 18 or older. Institution-specific account and learner rules may differ.</p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-black">AI processing</h2>
          <p>When you generate a roadmap or submit written practice, relevant goal and practice details are sent to the configured AI provider, currently DeepSeek. The separate name, age, and gender fields are not included in the roadmap-generation prompt. Avoid putting names, contact details, or other sensitive information into free-text fields because that text may be sent for processing.</p>
          <p>If you submit video evidence, the YouTube URL, activity criteria, and submitted evidence are sent to Google Gemini for evaluation. Videos uploaded through the recorder are set to public on YouTube. Do not upload a video containing information you do not want publicly available.</p>
          <p>A Gemini API key you enter is stored in this browser's local storage and sent to the application backend when video evaluation is requested. The backend forwards it to Google Gemini. Avoid storing a personal key on a shared device.</p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-black">Access and storage</h2>
          <p>Roadmaps, profiles, and attempts are associated with your account. Public learners can access only their own roadmap records. Institution records and evaluator tools are restricted by institution membership and role.</p>
          <p>You can delete saved profiles and roadmaps in the app. Deleting a roadmap also deletes its related attempts. Deleting a Supabase account does not currently trigger automatic cleanup of the separate application database; contact Navgurukul through its official channels to request account-data cleanup.</p>
          <p>The app stores your sign-in session, optional Gemini key, and active institution selection in browser local storage. Sign out and remove saved keys before leaving a shared device.</p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-black">Donations</h2>
          <p>The Donate link takes you to Navgurukul's external donation page. This learning application does not host that checkout or receive payment details through the link. Donation transactions are subject to the notices and terms shown on the donation site.</p>
          <a className="inline-flex font-bold underline underline-offset-4" href="https://www.navgurukul.org/donate" target="_blank" rel="noopener noreferrer">
            Visit Navgurukul's donation page
          </a>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-black">Questions</h2>
          <p>For privacy questions or account-data requests, use the contact channels on <a className="font-bold underline underline-offset-4" href="https://www.navgurukul.org" target="_blank" rel="noopener noreferrer">Navgurukul's official website</a>.</p>
        </section>

        <Link className="inline-flex font-bold underline underline-offset-4" to="/roadmap">Back to My Goal Achiever</Link>
      </main>
      <Footer />
    </div>
  );
}
