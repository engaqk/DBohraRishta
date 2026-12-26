import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    try {
        const authHeader = request.headers.get('authorization');
        if (authHeader !== 'secure_admin_session_active') {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        if (!adminDb || typeof adminDb.collection !== 'function') {
            return NextResponse.json({ error: 'Admin DB unavailable' }, { status: 503 });
        }

        const snap = await adminDb
            .collection('app_reviews')
            .orderBy('createdAt', 'desc')
            .limit(100)
            .get();

        const reviews = snap.docs.map((d: any) => {
            const data = d.data();
            return {
                id: d.id,
                ...data,
                createdAt: data.createdAt?.toMillis ? data.createdAt.toMillis() : data.createdAt || null,
            };
        });

        return NextResponse.json({ success: true, reviews });
    } catch (error: any) {
        console.error('Admin reviews error:', error);
        return NextResponse.json({ error: error.message || 'Failed to load reviews' }, { status: 500 });
    }
}
