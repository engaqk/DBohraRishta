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
        if (!roomId) {
            return NextResponse.json({ error: 'roomId is required' }, { status: 400 });
        }

        if (!adminDb || typeof adminDb.collection !== 'function') {
            return NextResponse.json({ error: 'Admin DB unavailable' }, { status: 503 });
        }

        const snap = await adminDb
            .collection('chats')
            .doc(roomId)
            .collection('messages')
            .orderBy('timestamp', 'asc')
            .limit(100)
            .get();

        const messages = snap.docs.map((d: any) => {
            const data = d.data();
            return {
                id: d.id,
                ...data,
                timestamp: data.timestamp?.toMillis ? data.timestamp.toMillis() : data.timestamp || null,
            };
        });

        return NextResponse.json({ success: true, messages });
    } catch (error: any) {
        console.error('Admin chat-messages error:', error);
        return NextResponse.json({ error: error.message || 'Failed to load messages' }, { status: 500 });
    }
}
