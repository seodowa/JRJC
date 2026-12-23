"use client"

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { useCMS } from "@/app/(client)/context/CMSContext";
import { isOptimizableImageSrc } from "@/utils/imageUtils";
import { buttonClass } from "./ui/button";

const NAVIGATION_LINKS = [
    { name: "Fleet", href: "/#cars" },
    { name: "Reviews", href: "/#reviews" },
    { name: "Track a booking", href: "/tracker" },
    { name: "About", href: "/#about-us" },
] as const;

export default function NavigationBar() {
    const { getImage } = useCMS();
    const [menuOpen, setMenuOpen] = useState(false);

    const navLogoUrl = getImage('navigation', 'logo', '/images/jrjc_logo.png');

    useEffect(() => {
        if (!menuOpen) return;

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                setMenuOpen(false);
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [menuOpen]);

    return (
        <>
            <header className="sticky top-0 z-50 w-full border-b border-line bg-paper/95 backdrop-blur-sm">
                <nav aria-label="Main" className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-4 sm:px-8 lg:px-16">
                    <Link href="/" className="flex items-center gap-3 text-ink">
                        <Image
                            src={navLogoUrl}
                            alt=""
                            width={36}
                            height={36}
                            sizes="36px"
                            unoptimized={!isOptimizableImageSrc(navLogoUrl)}
                            className="h-9 w-9 rounded-full object-cover"
                        />
                        <span className="font-display text-2xl font-semibold tracking-tight">JRJC</span>
                        <span className="hidden text-[13px] tracking-wide text-ink-2 sm:inline">Rent-a-Car · Bukidnon</span>
                    </Link>

                    <div className="hidden md:flex md:items-center md:gap-9">
                        {NAVIGATION_LINKS.map(({ name, href }) => (
                            <Link
                                key={name}
                                href={href}
                                className="font-sans text-[15px] text-ink hover:text-forest"
                            >
                                {name}
                            </Link>
                        ))}
                        <Link href="/book" className={buttonClass("primary", "md")}>
                            Book a car <span aria-hidden="true">→</span>
                        </Link>
                    </div>

                    <button
                        type="button"
                        onClick={() => setMenuOpen(true)}
                        aria-label="Open menu"
                        aria-expanded={menuOpen}
                        aria-controls="mobile-nav-drawer"
                        className="-mr-2 inline-flex h-11 w-11 items-center justify-center text-ink md:hidden"
                    >
                        <Menu size={24} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                </nav>
            </header>

            {menuOpen && (
                <>
                    <div
                        aria-hidden="true"
                        onClick={() => setMenuOpen(false)}
                        className="fixed inset-0 z-[90] bg-ink/30 md:hidden"
                    />
                    <div
                        id="mobile-nav-drawer"
                        role="dialog"
                        aria-modal="true"
                        aria-label="Navigation menu"
                        className="fixed inset-y-0 right-0 z-[100] flex h-dvh w-[82%] max-w-sm flex-col bg-paper px-6 pt-4 pb-8 md:hidden"
                    >
                        <button
                            type="button"
                            onClick={() => setMenuOpen(false)}
                            aria-label="Close menu"
                            className="-mr-2 mb-6 inline-flex h-11 w-11 items-center justify-center self-end text-ink"
                        >
                            <X size={24} strokeWidth={1.75} aria-hidden="true" />
                        </button>
                        <nav aria-label="Mobile navigation" className="flex flex-col">
                            {NAVIGATION_LINKS.map(({ name, href }) => (
                                <Link
                                    key={name}
                                    href={href}
                                    onClick={() => setMenuOpen(false)}
                                    className="border-b border-line py-4 font-display text-3xl text-ink hover:text-forest"
                                >
                                    {name}
                                </Link>
                            ))}
                            <Link
                                href="/book"
                                onClick={() => setMenuOpen(false)}
                                className={buttonClass("primary", "md", "mt-8")}
                            >
                                Book a car <span aria-hidden="true">→</span>
                            </Link>
                        </nav>
                    </div>
                </>
            )}
        </>
    );
}
