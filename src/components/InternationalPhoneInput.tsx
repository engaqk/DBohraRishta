"use client";

import React, { useMemo } from "react";

export interface CountryPhoneConfig {
    code: string;
    name: string;
    flag: string;
    dialCode: string;
    minDigits: number;
    maxDigits: number;
    placeholder: string;
}

export const COUNTRY_PHONE_LIST: CountryPhoneConfig[] = [
    { code: "IN", name: "India", flag: "🇮🇳", dialCode: "+91", minDigits: 10, maxDigits: 10, placeholder: "9876543210" },
    { code: "AE", name: "UAE", flag: "🇦🇪", dialCode: "+971", minDigits: 9, maxDigits: 9, placeholder: "501234567" },
    { code: "US", name: "USA / Canada", flag: "🇺🇸", dialCode: "+1", minDigits: 10, maxDigits: 10, placeholder: "4155552671" },
    { code: "GB", name: "United Kingdom", flag: "🇬🇧", dialCode: "+44", minDigits: 10, maxDigits: 10, placeholder: "7911123456" },
    { code: "PK", name: "Pakistan", flag: "🇵🇰", dialCode: "+92", minDigits: 10, maxDigits: 10, placeholder: "3001234567" },
    { code: "KE", name: "Kenya", flag: "🇰🇪", dialCode: "+254", minDigits: 9, maxDigits: 9, placeholder: "712345678" },
    { code: "TZ", name: "Tanzania", flag: "🇹🇿", dialCode: "+255", minDigits: 9, maxDigits: 9, placeholder: "712345678" },
    { code: "KW", name: "Kuwait", flag: "🇰🇼", dialCode: "+965", minDigits: 8, maxDigits: 8, placeholder: "50123456" },
    { code: "SA", name: "Saudi Arabia", flag: "🇸🇦", dialCode: "+966", minDigits: 9, maxDigits: 9, placeholder: "501234567" },
    { code: "QA", name: "Qatar", flag: "🇶🇦", dialCode: "+974", minDigits: 8, maxDigits: 8, placeholder: "50123456" },
    { code: "OM", name: "Oman", flag: "🇴🇲", dialCode: "+968", minDigits: 8, maxDigits: 8, placeholder: "91234567" },
    { code: "BH", name: "Bahrain", flag: "🇧🇭", dialCode: "+973", minDigits: 8, maxDigits: 8, placeholder: "36123456" },
    { code: "SG", name: "Singapore", flag: "🇸🇬", dialCode: "+65", minDigits: 8, maxDigits: 8, placeholder: "81234567" },
    { code: "AU", name: "Australia", flag: "🇦🇺", dialCode: "+61", minDigits: 9, maxDigits: 9, placeholder: "412345678" },
];

export function detectCountryFromPhone(value: string): { country: CountryPhoneConfig; localNumber: string } {
    const cleaned = (value || "").trim();
    if (!cleaned) {
        return { country: COUNTRY_PHONE_LIST[0], localNumber: "" };
    }

    const withPlus = cleaned.startsWith("+") ? cleaned : `+${cleaned.replace(/\D/g, "")}`;
    // Sort by dialCode length descending so +971 matches before +97 / +1
    const sorted = [...COUNTRY_PHONE_LIST].sort((a, b) => b.dialCode.length - a.dialCode.length);
    for (const c of sorted) {
        if (withPlus.startsWith(c.dialCode)) {
            const rest = withPlus.slice(c.dialCode.length).replace(/\D/g, "");
            return { country: c, localNumber: rest.slice(0, c.maxDigits) };
        }
    }

    const digits = cleaned.replace(/\D/g, "");
    return { country: COUNTRY_PHONE_LIST[0], localNumber: digits.slice(0, COUNTRY_PHONE_LIST[0].maxDigits) };
}

export function validateInternationalPhone(value: string): string | null {
    if (!value || !value.trim()) return "Mobile Number is required.";
    const { country, localNumber } = detectCountryFromPhone(value);
    if (!localNumber) return `Enter a valid ${country.name} mobile number.`;
    if (localNumber.length < country.minDigits || localNumber.length > country.maxDigits) {
        return `${country.name} (${country.dialCode}) mobile number must be ${
            country.minDigits === country.maxDigits
                ? `${country.maxDigits} digits`
                : `${country.minDigits}-${country.maxDigits} digits`
        }.`;
    }
    return null;
}

interface InternationalPhoneInputProps {
    value: string;
    onChange: (fullValue: string) => void;
    disabled?: boolean;
    hasError?: boolean;
}

export default function InternationalPhoneInput({
    value,
    onChange,
    disabled = false,
    hasError = false,
}: InternationalPhoneInputProps) {
    const { country, localNumber } = useMemo(() => detectCountryFromPhone(value), [value]);

    const handleCountryChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        const nextCountry = COUNTRY_PHONE_LIST.find((c) => c.code === e.target.value) || COUNTRY_PHONE_LIST[0];
        const trimmedLocal = localNumber.slice(0, nextCountry.maxDigits);
        onChange(`${nextCountry.dialCode}${trimmedLocal}`);
    };

    const handleNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const raw = e.target.value;
        // If user types a '+' prefix (e.g. +91 or +971), auto-detect country and switch flag
        if (raw.trim().startsWith("+")) {
            const detected = detectCountryFromPhone(raw);
            onChange(`${detected.country.dialCode}${detected.localNumber}`);
            return;
        }
        const digits = raw.replace(/\D/g, "").slice(0, country.maxDigits);
        onChange(`${country.dialCode}${digits}`);
    };

    return (
        <div
            className={`flex items-center w-full rounded-2xl border overflow-hidden transition-all shadow-sm ${
                disabled ? "bg-gray-100 opacity-75 cursor-not-allowed" : "bg-gray-50"
            } ${hasError ? "border-red-500 ring-1 ring-red-500" : "border-gray-200 focus-within:ring-2 focus-within:ring-[#881337]"}`}
        >
            <div className="relative flex items-center gap-1.5 pl-3 pr-2.5 py-4 border-r border-gray-200 shrink-0 select-none">
                <img
                    src={`https://flagcdn.com/w20/${country.code.toLowerCase()}.png`}
                    alt={country.name}
                    className="w-5 h-3.5 object-cover rounded-[2px] shrink-0"
                />
                <span className="text-sm font-bold text-gray-800 whitespace-nowrap">{country.dialCode}</span>
                <svg className="w-3.5 h-3.5 text-gray-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                </svg>
                <select
                    aria-label="Country code"
                    disabled={disabled}
                    value={country.code}
                    onChange={handleCountryChange}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                >
                    {COUNTRY_PHONE_LIST.map((c) => (
                        <option key={c.code} value={c.code}>
                            {c.dialCode} — {c.name}
                        </option>
                    ))}
                </select>
            </div>
            <input
                type="tel"
                inputMode="numeric"
                disabled={disabled}
                value={localNumber}
                onChange={handleNumberChange}
                maxLength={country.maxDigits}
                placeholder={country.placeholder}
                className="flex-1 min-w-0 w-full bg-transparent px-3.5 py-4 outline-none font-semibold text-gray-900 text-sm sm:text-base"
            />
        </div>
    );
}
