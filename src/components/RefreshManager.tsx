"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import toast from "react-hot-toast";

export default function RefreshManager() {
    const currentVersionRef = useRef<string | null>(null);
    const pathname = usePathname();

    useEffect(() => {
        const checkVersion = async () => {
            try {
                const res = await fetch(`/api/version?t=${Date.now()}`, { cache: 'no-store' });
                const data = await res.json();
                const currentServerVersion = data.version;
                if (!currentServerVersion || currentServerVersion === 'development') return;

                const storedVersion = localStorage.getItem('app_build_version');

                if (!storedVersion) {
                    localStorage.setItem('app_build_version', currentServerVersion);
                    currentVersionRef.current = currentServerVersion;
                    return;
                }

                if (storedVersion !== currentServerVersion) {
                    console.log("New version detected:", currentServerVersion, "replacing:", storedVersion);

                    // If user is actively typing in a form or input, postpone reload
                    const activeEl = document.activeElement;
                    const isTyping = activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || (activeEl as HTMLElement).isContentEditable);

                    if (!isTyping) {
                        localStorage.setItem('app_build_version', currentServerVersion);
                        try {
                            if ('caches' in window) {
                                const cacheKeys = await caches.keys();
                                await Promise.all(cacheKeys.map(k => caches.delete(k)));
                            }
                            if ('serviceWorker' in navigator) {
                                const regs = await navigator.serviceWorker.getRegistrations();
                                await Promise.all(regs.map(r => r.update().catch(() => {})));
                            }
                        } catch (_) {}
                        sessionStorage.setItem('app_just_updated', 'true');
                        (window as any).location.reload();
                    } else {
                        sessionStorage.setItem('pendingUpdate', 'true');
                        sessionStorage.setItem('pendingUpdateVersion', currentServerVersion);
                    }
                }
            } catch (e) {}
        };

        // Check initially and periodically every 25 seconds
        const initialTimer = setTimeout(checkVersion, 2000);
        const intervalTimer = setInterval(checkVersion, 25 * 1000);

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') checkVersion();
        };
        document.addEventListener('visibilitychange', handleVisibilityChange);
        window.addEventListener('focus', checkVersion);
        window.addEventListener('online', checkVersion);

        return () => {
            clearTimeout(initialTimer);
            clearInterval(intervalTimer);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            window.removeEventListener('focus', checkVersion);
            window.removeEventListener('online', checkVersion);
        };
    }, []);

    // SILENT NAVIGATION REFRESH:
    // When the user moves between pages/tabs, we refresh if an update was found.
    useEffect(() => {
        if (sessionStorage.getItem('pendingUpdate') === 'true') {
            console.log("Applying pending update silently on navigation...");
            const nextVer = sessionStorage.getItem('pendingUpdateVersion');
            if (nextVer) localStorage.setItem('app_build_version', nextVer);
            sessionStorage.removeItem('pendingUpdate');
            sessionStorage.removeItem('pendingUpdateVersion');
            try {
                if ('caches' in window) {
                    caches.keys().then(keys => Promise.all(keys.map(k => caches.delete(k)))).finally(() => {
                        (window as any).location.reload();
                    });
                } else {
                    (window as any).location.reload();
                }
            } catch (_) {
                (window as any).location.reload();
            }
        }
    }, [pathname]);

    useEffect(() => {
        if (sessionStorage.getItem('app_just_updated') === 'true') {
            setTimeout(() => {
                toast.success("53DBohraRishta updated to latest version!", { icon: "✨", duration: 4000 });
                sessionStorage.removeItem('app_just_updated');
            }, 1000);
        }
    }, []);

    return null;
}
