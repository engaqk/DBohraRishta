import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';

export const dynamic = 'force-dynamic';

/**
 * Weekly New-Matches Digest endpoint (for Vercel Cron or Admin trigger).
 * Returns summary of newly ITS-verified profiles from the last 7 days.
 */
export async function GET() {
    try {
        if (!adminDb || typeof adminDb.collection !== 'function') {
            return NextResponse.json({ error: 'Admin DB unavailable' }, { status: 503 });
        }

        const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        const snap = await adminDb
            .collection('users')
            .where('isItsVerified', '==', true)
            .limit(100)
            .get();

        let newMaleCount = 0;
        let newFemaleCount = 0;

        snap.docs.forEach((d: any) => {
            const data = d.data();
            const created = data.createdAt?.toDate ? data.createdAt.toDate() : (data.createdAt ? new Date(data.createdAt) : null);
            if (created && created >= sevenDaysAgo) {
                if ((data.gender || '').toLowerCase() === 'male') newMaleCount++;
                else if ((data.gender || '').toLowerCase() === 'female') newFemaleCount++;
            }
        });

        return NextResponse.json({
            success: true,
            period: 'last_7_days',
            newVerifiedMale: newMaleCount,
            newVerifiedFemale: newFemaleCount,
            totalNewVerified: newMaleCount + newFemaleCount,
        });
    } catch (error: any) {
        console.error('Weekly digest error:', error);
        return NextResponse.json({ error: error.message || 'Failed to generate digest' }, { status: 500 });
    }
}
