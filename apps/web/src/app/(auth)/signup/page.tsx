import { SignupForm } from "@/components/store/auth-forms";
import { safePath } from "@/lib/safe-path";

export const metadata = { title: "Create an account" };

export default async function SignupPage(props: PageProps<"/signup">) {
  const sp = await props.searchParams;
  // only allow same-site paths as the destination after sign up
  const next = safePath(sp.next);
  return <SignupForm next={next} />;
}
