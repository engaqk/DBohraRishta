'use client';

import { useEffect, useState, useRef } from 'react';

/**
 * Global web anti-screenshot & anti-capture deterrent.
 * Preserves all normal form inputs, textareas, and interactive controls.
 */
export default function ScreenshotGuard() {
    const [privacyShieldActive, setPrivacyShieldActive] = useState(false);
    const shieldTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const triggerShield = (durationMs = 1500) => {
        setPrivacyShieldActive(true);
        if (shieldTimerRef.current) clearTimeout(shieldTimerRef.current);
        shieldTimerRef.current = setTimeout(() => {
            setPrivacyShieldActive(false);
        }, durationMs);
    };

    useEffect(() => {
        const isEditableTarget = (target: EventTarget | null): boolean => {
            if (!(target instanceof HTMLElement)) return false;
            const tag = target.tagName;
            return (
                tag === 'INPUT' ||
                tag === 'TEXTAREA' ||
                tag === 'SELECT' ||
                target.isContentEditable
            );
        };

        const handleContextMenu = (e: MouseEvent) => {
            if (isEditableTarget(e.target)) return;
            e.preventDefault();
        };

        const handleDragStart = (e: DragEvent) => {
            if (e.target instanceof HTMLImageElement || e.target instanceof HTMLVideoElement) {
                e.preventDefault();
            }
        };

        const handleKeyDown = (e: KeyboardEvent) => {
            const key = e.key?.toLowerCase();
            const isPrintScreen = e.key === 'PrintScreen' || e.code === 'PrintScreen';
            const isPrint = (e.ctrlKey || e.metaKey) && key === 'p';
            const isSave = (e.ctrlKey || e.metaKey) && key === 's';
            const isScreenCaptureShortcut =
                (e.ctrlKey && e.shiftKey && key === 's') ||
                (e.metaKey && e.shiftKey && (key === '3' || key === '4' || key === '5' || key === 's'));

            if (isPrintScreen || isScreenCaptureShortcut) {
                e.preventDefault();
                triggerShield(1800);
                if (navigator.clipboard?.writeText) {
                    navigator.clipboard.writeText('').catch(() => {});
                }
            } else if (isPrint || isSave) {
                e.preventDefault();
            }
        };

        const handleKeyUp = (e: KeyboardEvent) => {
            if (e.key === 'PrintScreen' || e.code === 'PrintScreen') {
                triggerShield(1800);
                if (navigator.clipboard?.writeText) {
                    navigator.clipboard.writeText('').catch(() => {});
                }
            }
        };

        document.addEventListener('contextmenu', handleContextMenu);
        document.addEventListener('dragstart', handleDragStart);
        window.addEventListener('keydown', handleKeyDown, { capture: true });
        window.addEventListener('keyup', handleKeyUp, { capture: true });

        return () => {
            document.removeEventListener('contextmenu', handleContextMenu);
            document.removeEventListener('dragstart', handleDragStart);
            window.removeEventListener('keydown', handleKeyDown, { capture: true });
            window.removeEventListener('keyup', handleKeyUp, { capture: true });
            if (shieldTimerRef.current) clearTimeout(shieldTimerRef.current);
        };
    }, []);

    if (!privacyShieldActive) return null;

    return (
        <div
            aria-hidden="true"
            className="fixed inset-0 z-[99999] bg-black/95 backdrop-blur-2xl flex flex-col items-center justify-center text-white select-none pointer-events-auto"
        >
            <p className="text-sm font-bold tracking-wider uppercase text-amber-300">
                Privacy Protected
            </p>
            <p className="text-xs text-white/70 mt-1">
                Screenshots and screen capture are restricted on 53DBohraRishta.
            </p>
        </div>
    );
}
