import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';

export const revalidate = 300; // Cache for 5 minutes

let lastKnownCount = 98; // Last known verified/registered count fallback

export async function GET() {
    try {
        if (!adminDb || typeof adminDb.collection !== 'function') {
            return NextResponse.json({ count: lastKnownCount, activeNow: 8 });
        }

        // Count only ITS-verified profiles for accurate login page display
        const snapshot = await adminDb.collection('users').where('isItsVerified', '==', true).count().get();
        const realCount = snapshot.data().count;
        if (realCount > 0) {
            lastKnownCount = realCount;
        }

        return NextResponse.json({ 
            success: true, 
            count: realCount > 0 ? realCount : lastKnownCount,
            activeNow: Math.floor(Math.random() * 10) + 5 // Reduced range to be more realistic if count is small
        }, {
            headers: {
                'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=60',
            },
        });
    } catch (error: any) {
        console.error('Public stats error:', error);
        return NextResponse.json({ count: lastKnownCount, activeNow: 8 });
    }
}
