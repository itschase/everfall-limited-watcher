import { Link } from "@tanstack/react-router";
import type { LegalPageContentConfig } from "@/lib/api";
import { safePageDestination } from "../../../shared/pageSections";
import { cn } from "@/lib/utils";
import { SiteIcon } from "@/components/common/SiteIcon";
import { getSpacingClasses } from "@/components/common/pageLayoutPresets";
import { Card } from "@/components/ui/card";
import { LEGAL_ADDITIONAL_COPY } from "../../../shared/legalContent";

export function LegalPageSections({
  kind,
  config,
  platformServerNotice,
  previewMode = false,
  signInNotice,
  deliveryNotice,
  notificationNotice,
  notificationSourceNotice,
}: {
  kind: "privacy" | "terms";
  config: LegalPageContentConfig;
  platformServerNotice?: string;
  previewMode?: boolean;
  signInNotice?: string;
  deliveryNotice?: string;
  notificationNotice?: string;
  notificationSourceNotice?: string;
}) {
  const spacing = getSpacingClasses(config.spacingPreset);
  const leftAligned = config.sectionAlignment !== "center";

  const visibleSections = config.sections.filter(section => section.enabled !== false);
  const contactUrl = safePageDestination(config.contactUrl);
  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(config.contactEmail || "");

  return (
    <div
      className={cn(
        "mx-auto w-full min-w-0 max-w-4xl px-4 sm:px-6 lg:px-8",
        config.spacingPreset === "compact"
          ? "py-8"
          : config.spacingPreset === "spacious"
            ? "py-16"
            : "py-12"
      )}
    >
      <Card className={cn("p-5 sm:p-8 lg:p-10", spacing.stackGap)}>
        {config.showHeader !== false && (
          <div className={cn("border-b border-border pb-6", !leftAligned && "text-center")}>

            <h1 className=" text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {config.heading}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Effective: {config.effectiveDate} &bull; {config.operatorName}{config.operatorCountry ? `, ${config.operatorCountry}` : ""}
            </p>
            {config.subheading && (
              <p className="mt-3 text-sm leading-relaxed text-zinc-300">{config.subheading}</p>
            )}
          </div>
        )}

        <div className="space-y-6 text-sm leading-relaxed text-zinc-300">
          <section className="space-y-2"><h2 className="text-base font-semibold text-white sm:text-lg">{config.notificationHeading ?? LEGAL_ADDITIONAL_COPY[kind].notificationHeading}</h2><p>{notificationNotice ?? config.notificationNotice ?? LEGAL_ADDITIONAL_COPY[kind].notificationNotice}</p></section>
          <section className="space-y-2"><h2 className="text-base font-semibold text-white sm:text-lg">{config.notificationSourceHeading ?? LEGAL_ADDITIONAL_COPY[kind].notificationSourceHeading}</h2><p>{notificationSourceNotice ?? config.notificationSourceNotice ?? LEGAL_ADDITIONAL_COPY[kind].notificationSourceNotice}</p></section>
          {config.showSections !== false &&
            visibleSections.map((sec) => (
              <section key={sec.id} className="space-y-2">
                <h2 className="flex items-center gap-2 text-base font-semibold text-white sm:text-lg">
                  {sec.icon && (
                    <SiteIcon name={sec.icon} fallback="file-text" className="h-4 w-4 shrink-0 text-zinc-400" />
                  )}
                  <span>{sec.heading}</span>
                </h2>
                <p className="whitespace-pre-line">{sec.body}</p>
              </section>
            ))}

          {(signInNotice ?? config.signInNotice) && (
            <section className="space-y-2">
              <h2 className="text-base font-semibold text-white sm:text-lg">{config.signInHeading ?? "Sign-in security"}</h2>
              <p>{signInNotice ?? config.signInNotice}</p>
            </section>
          )}

          {(deliveryNotice ?? config.deliveryNotice) && (
            <section className="space-y-2">
              <h2 className="text-base font-semibold text-white sm:text-lg">{config.deliveryHeading ?? "Alert delivery during interruptions"}</h2>
              <p>{deliveryNotice ?? config.deliveryNotice}</p>
            </section>
          )}

          {platformServerNotice && (
            <section className="space-y-2">
              <h2 className="text-base font-semibold text-white sm:text-lg">Public Discord server</h2>
              <p>{platformServerNotice}</p>
            </section>
          )}

          {config.publicationNotice && <section className="space-y-2"><h2 className="text-base font-semibold text-white sm:text-lg">{config.publicationHeading}</h2><p>{config.publicationNotice}</p></section>}

          {config.showContact !== false && (
            <section className="space-y-2 border-t border-border pt-6">
              <h2 className="text-base font-semibold text-white sm:text-lg">
                {config.contactHeading ?? "Contact"}
              </h2>
              {config.contactText && <p className="whitespace-pre-line">{config.contactText}</p>}
              {config.contactEmail && <p className="break-words">{isEmail && !config.contactEmail.endsWith("@users.noreply.github.com") && !previewMode ? <a href={`mailto:${config.contactEmail}`} className="underline underline-offset-4">{config.contactEmail}</a> : config.contactEmail}</p>}
              {contactUrl && (previewMode ? <span className="underline underline-offset-4">{contactUrl}</span> : <a href={contactUrl} className="break-words underline underline-offset-4" target="_blank" rel="noopener noreferrer">{contactUrl}</a>)}
              <p className="mt-3">{previewMode ? <span className="underline">{kind === "privacy" ? "Terms of Service" : "Privacy Policy"}</span> : <Link to={kind === "privacy" ? "/terms-of-service" : "/privacy-policy"} className="underline underline-offset-4">{kind === "privacy" ? "Terms of Service" : "Privacy Policy"}</Link>}</p>
            </section>
          )}
        </div>
      </Card>
    </div>
  );
}
