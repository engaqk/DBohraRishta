import { NextResponse } from 'next/server';
import { sendPushNotificationToUser, notifyAdmins } from '@/lib/pushNotificationServer';
import { adminDb } from '@/lib/firebase/admin';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
    try {
        const body = await req.json();
        const { targetUserId, notifyAdmin, title, body: msgBody, url, data } = body;

        if (!title || !msgBody) {
            return NextResponse.json({ error: 'Missing title or body' }, { status: 400 });
        }

        if (notifyAdmin) {
            await notifyAdmins({
                title,
                body: msgBody,
                url: url || '/admin/approvals',
                data: {
                    ...(data || {}),
                    audience: 'admin'
                }
            });
            return NextResponse.json({ success: true, target: 'admins' });
        }

        if (!targetUserId) {
            return NextResponse.json({ error: 'Missing targetUserId' }, { status: 400 });
        }

        // Guard 1: Prevent self-notifications (sender should never receive their own notification)
        if (data?.senderId && data.senderId === targetUserId) {
            return NextResponse.json({ success: true, skipped: true, reason: 'Self-notification blocked' });
        }

        // Guard 2: Prevent candidate-to-candidate notifications from leaking to admin service account
        if (targetUserId === 'admin-panel-service-account') {
            return NextResponse.json({ success: true, skipped: true, reason: 'Admin account excluded from candidate notifications' });
        }

        // Guard 3: Enforce opposite-gender communication & block admin accounts from candidate notifications
        if (adminDb) {
            const targetSnap = await adminDb.collection('users').doc(targetUserId).get();
            const targetData = targetSnap.data();
            if (targetData?.role === 'admin' || targetData?.isAdmin === true) {
                return NextResponse.json({ success: true, skipped: true, reason: 'Admin account excluded from candidate notifications' });
            }

            if (data?.senderId) {
                const senderSnap = await adminDb.collection('users').doc(data.senderId).get();
                const senderGender = (senderSnap.data()?.gender || '').toLowerCase().trim();
                const targetGender = (targetData?.gender || '').toLowerCase().trim();
                if (senderGender && targetGender && senderGender === targetGender) {
                    return NextResponse.json({ success: true, skipped: true, reason: 'Same-gender notification blocked' });
                }
            }
        }

        const result = await sendPushNotificationToUser(targetUserId, {
            title,
            body: msgBody,
            url: url || '/',
            data: {
                ...(data || {}),
                audience: 'candidate',
                targetUserId
            }
        });

        return NextResponse.json({ success: true, result });
    } catch (err: any) {
        console.error('[PushAPI] Error sending push notification:', err);
        return NextResponse.json({ error: err?.message || 'Failed to dispatch push notification' }, { status: 500 });
    }
}
