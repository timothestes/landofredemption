import { forgotPasswordAction } from "../../../app/actions";
import { FormMessage, Message } from "../../../components/form-message";
import { SubmitButton } from "../../../components/submit-button";
import { Turnstile } from "../../../components/turnstile";
import { Input } from "../../../components/ui/input";
import { Label } from "../../../components/ui/label";
import Link from "next/link";
import { AuthHeading } from "../AuthHeading";

export const metadata = {
  title: "Reset Password",
  description: "Request a link to reset your Land of Redemption password.",
};

export default async function ForgotPassword(props: {
  searchParams: Promise<Message>;
}) {
  const searchParams = await props.searchParams;
  return (
    <div className="w-full">
      <AuthHeading
        title="Reset Password"
        idle={"error" in searchParams ? "sad" : "success" in searchParams ? "happy" : "question"}
      >
        Already have an account?{" "}
        <Link className="text-primary hover:text-primary/80 font-medium underline" href="/sign-in">
          Sign in
        </Link>
      </AuthHeading>

      <form className="flex flex-col w-full">
        <div className="space-y-6 mb-8">
          <div className="space-y-3">
            <Label htmlFor="email" className="text-foreground font-medium text-base">Email</Label>
            <Input
              name="email"
              id="email"
              placeholder="you@example.com"
              required
              className="h-11"
            />
          </div>
        </div>

        {/* A new key on every server render: tokens are single-use, so a
            failed submit that lands back here needs a fresh widget. */}
        <Turnstile key={Date.now()} />

        <SubmitButton
          className="mt-4 h-11 w-full"
          // @ts-ignore
          formAction={forgotPasswordAction}>
          Reset Password
        </SubmitButton>
        
        <FormMessage message={searchParams} />
      </form>
    </div>
  );
}
