import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    try {
        const authHeader = request.headers.get('authorization');
        if (authHeader !== 'secure_admin_session_active') {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { searchParams } = new URL(request.url);
        const roomId = searchParams.get('roomId');
        const userA = searchParams.get('userA');
        const userB = searchParams.get('userB');
        if (!roomId) {
            return NextResponse.json({ error: 'roomId is required' }, { status: 400 });
        }

        if (!adminDb || typeof adminDb.collection !== 'function') {
            return NextResponse.json({ error: 'Admin DB unavailable' }, { status: 503 });
        }

        let snap = await adminDb
            .collection('chats')
            .doc(roomId)
            .collection('messages')
            .limit(100)
            .get();

        if (snap.empty && userA && userB) {
            const candidates = [
                [userA, userB].sort().join('_'),
                `${userA}_${userB}`,
                `${userB}_${userA}`,
            ];
            for (const cid of candidates) {
                if (cid === roomId) continue;
                const trySnap = await adminDb
                    .collection('chats')
                    .doc(cid)
                    .collection('messages')
                    .limit(100)
                    .get();
                if (!trySnap.empty) {
                    snap = trySnap;
                    break;
                }
            }
        }

        const messages = snap.docs
            .map((d: any) => {
                const data = d.data();
                const rawTs = data.timestamp || data.createdAt;
                const tsMs = rawTs?.toMillis ? rawTs.toMillis() : (typeof rawTs === 'number' ? rawTs : (rawTs ? new Date(rawTs).getTime() : 0));
                return {
                    id: d.id,
                    ...data,
                    timestamp: tsMs || null,
                };
            })
            .sort((a: any, b: any) => (a.timestamp || 0) - (b.timestamp || 0));

        return NextResponse.json({ success: true, messages });
    } catch (error: any) {
        console.error('Admin chat-messages error:', error);
        return NextResponse.json({ error: error.message || 'Failed to load messages' }, { status: 500 });
    }
}
