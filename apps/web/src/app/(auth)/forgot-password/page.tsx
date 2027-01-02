import { ForgotPasswordForm } from "@/components/store/auth-forms";
import { safePath } from "@/lib/safe-path";

export const metadata = { title: "Reset your password" };

export default async function ForgotPasswordPage(props: PageProps<"/forgot-password">) {
  const sp = await props.searchParams;
  // only allow same-site paths as the destination after the reset
  const next = safePath(sp.next);
  const email = typeof sp.email === "string" ? sp.email : "";
  return <ForgotPasswordForm next={next} initialEmail={email} audience={sp.as === "staff" ? "staff" : "shopper"} />;
}
