import Image from "next/image";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Provider = "google" | "github";

const PROVIDERS: Array<{ id: Provider; label: string; logo: string }> = [
  { id: "google", label: "Google", logo: "/auth-google.svg" },
  { id: "github", label: "GitHub", logo: "/auth-github.svg" },
];

/**
 * CloudHike hands the session token back in the URL fragment, so the browser is
 * sent to our own /auth/complete page rather than straight into the dashboard.
 * Plain links keep the OAuth start a full-page navigation.
 */
export function SocialButtons({
  authUrl,
  appUrl,
  next,
}: {
  authUrl: string | null;
  appUrl: string;
  next: string;
}) {
  if (!authUrl) return null;

  const completeUrl = `${appUrl}/auth/complete?next=${encodeURIComponent(next)}`;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        {PROVIDERS.map((provider) => (
          <a
            key={provider.id}
            href={`${authUrl}/social/${provider.id}?to=${encodeURIComponent(completeUrl)}`}
            rel="nofollow"
            className={cn(buttonVariants({ variant: "outline" }), "h-9 gap-2")}
          >
            <Image
              src={provider.logo}
              alt=""
              width={16}
              height={16}
              unoptimized
              className="size-4"
            />
            <span>{provider.label}</span>
          </a>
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
