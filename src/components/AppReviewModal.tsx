'use client';

import React, { useState } from 'react';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { Star, X } from 'lucide-react';
import toast from 'react-hot-toast';

interface AppReviewModalProps {
    isOpen: boolean;
    onClose: () => void;
    userId: string;
    userName?: string;
    userEmail?: string;
}

export default function AppReviewModal({
    isOpen,
    onClose,
    userId,
    userName,
    userEmail,
}: AppReviewModalProps) {
    const [rating, setRating] = useState<number>(5);
    const [review, setReview] = useState<string>('');
    const [submitting, setSubmitting] = useState(false);

    if (!isOpen) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!userId) return;
        setSubmitting(true);
        try {
            await setDoc(doc(db, 'app_reviews', userId), {
                userId,
                userName: userName || 'Member',
                userEmail: userEmail || '',
                rating,
                review: review.trim(),
                createdAt: serverTimestamp(),
            });
            try {
                localStorage.setItem(`app_review_submitted_${userId}`, '1');
            } catch {}
            toast.success('JazakAllah Khair! Your feedback has been saved privately.');
            onClose();
        } catch {
            toast.error('Could not save review right now.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div
            className="fixed inset-0 z-[160] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={onClose}
        >
            <div
                className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-rose-100"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="bg-[#881337] text-white px-5 py-4 flex items-center justify-between">
                    <div>
                        <h3 className="text-sm font-black">Share Your Experience</h3>
                        <p className="text-[11px] text-rose-100">Private feedback for 53DBohraRishta</p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded-full hover:bg-white/10 transition"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-5 space-y-4">
                    <div className="flex items-center justify-center gap-2 py-1">
                        {[1, 2, 3, 4, 5].map((star) => (
                            <button
                                key={star}
                                type="button"
                                onClick={() => setRating(star)}
                                className="p-1 transition-transform active:scale-90 cursor-pointer"
                            >
                                <Star
                                    className={`w-8 h-8 ${
                                        star <= rating
                                            ? 'fill-amber-400 text-amber-400'
                                            : 'text-gray-300'
                                    }`}
                                />
                            </button>
                        ))}
                    </div>

                    <textarea
                        value={review}
                        onChange={(e) => setReview(e.target.value)}
                        rows={3}
                        placeholder="How has your experience been on 53DBohraRishta? (Private — not shown publicly)"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs text-gray-900 focus:outline-none focus:border-[#881337] resize-none"
                    />

                    <button
                        type="submit"
                        disabled={submitting}
                        className="w-full py-2.5 rounded-xl bg-[#881337] hover:bg-[#6b0f2b] text-white text-xs font-black shadow-md transition disabled:opacity-60 cursor-pointer"
                    >
                        {submitting ? 'Submitting...' : 'Submit Private Review'}
                    </button>
                </form>
            </div>
        </div>
    );
}
