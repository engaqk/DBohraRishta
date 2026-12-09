"use client";
import { usePathname } from 'next/navigation';

export default function PageWrapper({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const noNavPages = ['/login', '/onboarding'];
    const needsPadding = !noNavPages.includes(pathname);
    return (
        <div className={`min-h-screen flex flex-col ${needsPadding ? 'pt-16' : ''}`}>
            <div className="flex-1">{children}</div>
            <footer className="w-full py-4 px-4 text-center text-xs text-gray-500 border-t border-rose-100/70 bg-white/80 backdrop-blur-xs">
                Developed and Maintained by{' '}
                <a
                    href="https://proconixsoftware.vercel.app/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-[#881337] hover:underline"
                >
                    proconixsoftware.vercel.app
                </a>
            </footer>
        </div>
    );
}
