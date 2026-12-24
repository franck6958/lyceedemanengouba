"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { CircleHelp, House, Phone } from "lucide-react";
import { PHONE_NAV, PhoneNavItem, phoneNavLink } from "@/components/phone-nav-item";
import { cn } from "@/lib/utils";

const TABS = [
  { id: "content", key: "home", icon: House },
  { id: "faq", key: "help", icon: CircleHelp },
  { id: "contact", key: "contact", icon: Phone },
] as const;

/** Bottom bar of the public home page; follows the section being read. */
export function PhoneNav({ hasContact }: { hasContact: boolean }) {
  const t = useTranslations("landing.phone");
  const [active, setActive] = useState<string>("content");

  useEffect(() => {
    const update = () => {
      const reached = TABS.filter(({ id }) => {
        const section = document.getElementById(id);
        return (
          section && section.getBoundingClientRect().top <= window.innerHeight / 2
        );
      });
      setActive(reached.at(-1)?.id ?? "content");
    };
    const frame = requestAnimationFrame(update);
    window.addEventListener("scroll", update, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", update);
    };
  }, []);

  return (
    <nav aria-label={t("navLabel")} className={cn(PHONE_NAV, "md:hidden")}>
      {TABS.filter(({ id }) => id !== "contact" || hasContact).map(
        ({ id, key, icon: Icon }) => (
          <a
            key={id}
            href={`#${id}`}
            aria-current={active === id ? "true" : undefined}
            className={phoneNavLink(active === id)}
          >
            <PhoneNavItem active={active === id} label={t(key)}>
              <Icon aria-hidden />
            </PhoneNavItem>
          </a>
        )
      )}
    </nav>
  );
}
