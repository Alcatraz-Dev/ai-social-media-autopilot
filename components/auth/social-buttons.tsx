import { Button } from "@/components/ui/button";
import { GitHubLogo, GoogleLogo } from "@/components/auth/provider-logos";
import { signInSocialAction } from "@/app/(auth)/actions";

type Provider = "google" | "github";

const PROVIDERS: Array<{
  id: Provider;
  label: string;
  Logo: (props: { className?: string }) => React.ReactElement;
}> = [
  { id: "google", label: "Google", Logo: GoogleLogo },
  { id: "github", label: "GitHub", Logo: GitHubLogo },
];

/**
 * Better Auth exposes each provider at /api/auth/sign-in/social. The server
 * action hands back the provider URL, so this stays a plain form POST.
 */
export function SocialButtons({
  next,
  providers,
}: {
  next: string;
  providers: Record<Provider, boolean>;
}) {
  const available = PROVIDERS.filter((provider) => providers[provider.id]);
  if (available.length === 0) return null;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        {available.map((provider) => (
          <form key={provider.id} action={signInSocialAction}>
            <input type="hidden" name="provider" value={provider.id} />
            <input type="hidden" name="next" value={next} />
            <Button type="submit" variant="outline" className="h-9 w-full gap-2">
              <provider.Logo className="size-4" />
              <span>{provider.label}</span>
            </Button>
          </form>
        ))}
      </div>

      <div className="flex items-center gap-3" aria-hidden>
        <span className="h-px flex-1 bg-border" />
        <span className="text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">
          or use email
        </span>
        <span className="h-px flex-1 bg-border" />
      </div>
    </div>
  );
}
