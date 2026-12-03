import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import * as admin from 'firebase-admin';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
    try {
        if (!adminDb) {
            return NextResponse.json({ error: 'Database service unavailable' }, { status: 503 });
        }

        const body = await req.json();
        const { currentUserId, targetUserId } = body;

        if (!currentUserId || !targetUserId) {
            return NextResponse.json({ error: 'Missing currentUserId or targetUserId' }, { status: 400 });
        }

        if (targetUserId.includes('service-account') || targetUserId.includes('admin-') || currentUserId === targetUserId) {
            return NextResponse.json({ error: 'Invalid candidate target' }, { status: 400 });
        }

        const [currUserDoc, targetUserDoc] = await Promise.all([
            adminDb.collection('users').doc(currentUserId).get(),
            adminDb.collection('users').doc(targetUserId).get()
        ]);

        if (!currUserDoc.exists || !targetUserDoc.exists) {
            return NextResponse.json({ error: 'Candidate profile not found' }, { status: 404 });
        }

        const targetData = targetUserDoc.data();
        if (targetData?.status === 'archived' || targetData?.status === 'deleted' || targetData?.status === 'deactivated' || !targetData?.name) {
            return NextResponse.json({ error: 'Candidate profile is inactive or incomplete' }, { status: 400 });
        }

        const currGender = (currUserDoc.data()?.gender || '').toLowerCase().trim();
        const targetGender = (targetData?.gender || '').toLowerCase().trim();
        if (currGender && targetGender && currGender === targetGender) {
            return NextResponse.json({ error: 'Same-gender communication is not permitted' }, { status: 403 });
        }

        const sortedIds = [currentUserId, targetUserId].sort();
        const roomId = `direct_${sortedIds.join('_')}`;

        const roomRef = adminDb.collection('rishta_requests').doc(roomId);
        const snap = await roomRef.get();

        if (!snap.exists) {
            await roomRef.set({
                from: currentUserId,
                to: targetUserId,
                participants: [currentUserId, targetUserId],
                status: 'open_chat',
                isOpenChat: true,
                createdAt: admin.firestore.FieldValue.serverTimestamp(),
                timestamp: admin.firestore.FieldValue.serverTimestamp(),
                updatedAt: admin.firestore.FieldValue.serverTimestamp(),
                initiator: currentUserId
            });
        } else {
            // Room exists, ensure isOpenChat is true
            await roomRef.set({
                isOpenChat: true,
                updatedAt: admin.firestore.FieldValue.serverTimestamp()
            }, { merge: true });
        }

        return NextResponse.json({
            success: true,
            roomId,
            id: roomId
        });
    } catch (err: any) {
        console.error('Error in initiate-direct API:', err);
        return NextResponse.json({ error: err?.message || 'Failed to initiate room' }, { status: 500 });
    }
}
