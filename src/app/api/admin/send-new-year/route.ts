import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { sendEmailDirect } from '@/lib/emailServiceServer';

export const dynamic = 'force-dynamic';

export function getNewYear2027Template(firstName: string) {
    return `
        <div style="font-family:Georgia,serif;max-width:600px;margin:0 auto;border:2px solid #D4AF37;border-radius:20px;overflow:hidden;background:#ffffff;">
            <div style="background:linear-gradient(135deg,#4c0519 0%,#881337 60%,#4c0519 100%);color:#ffffff;padding:32px 24px;text-align:center;">
                <div style="display:inline-block;width:54px;height:54px;line-height:54px;border-radius:50%;background:#fffbeb;color:#881337;font-weight:900;font-size:22px;border:2px solid #D4AF37;margin-bottom:12px;">53</div>
                <h1 style="margin:0;font-size:26px;color:#fde68a;letter-spacing:0.5px;">✨ Happy New Year 2027 ✨</h1>
                <p style="margin:8px 0 0;font-size:12px;color:#fecdd3;letter-spacing:2px;text-transform:uppercase;">53DBohraRishta — Dawoodi Bohra Community</p>
            </div>
            <div style="padding:28px 24px;color:#1f2937;font-size:15px;line-height:1.7;">
                <p style="margin-top:0;">As-salaamu alaykum <strong>${firstName}</strong>,</p>
                <p>Wishing you and your family a blessed, joyful, and barakat-filled <strong>New Year 2027</strong>!</p>
                <p>May Allah Ta&apos;ala grant you barakat, peace, and a righteous, harmonious life partner this year, Insha Allah.</p>
                <div style="background:#fffbeb;border-left:4px solid #D4AF37;padding:16px;border-radius:10px;margin:20px 0;">
                    <p style="margin:0;font-size:13px;color:#78350f;">
                        <strong>💡 New Year Tip:</strong> Log in today to explore newly ITS Card Verified profiles, update your Mindset Polls, and connect with families who share your values.
                    </p>
                </div>
                <div style="text-align:center;margin-top:26px;">
                    <a href="https://www.53dbohrarishta.in/" style="background:#881337;color:#ffffff;text-decoration:none;padding:13px 28px;border-radius:12px;font-weight:bold;font-size:14px;display:inline-block;">
                        Open 53DBohraRishta
                    </a>
                </div>
                <p style="margin-top:26px;font-size:12px;color:#6b7280;text-align:center;">
                    Warm regards &amp; Duas,<br/><strong>Team 53DBohraRishta</strong>
                </p>
            </div>
        </div>
    `;
}

export async function POST(request: Request) {
    try {
        const authHeader = request.headers.get('authorization');
        if (authHeader !== 'secure_admin_session_active') {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        if (!adminDb || typeof adminDb.collection !== 'function') {
            return NextResponse.json({ error: 'Admin DB unavailable' }, { status: 503 });
        }

        const snap = await adminDb
            .collection('users')
            .where('isItsVerified', '==', true)
            .get();

        let sentCount = 0;
        for (const d of snap.docs) {
            const u = d.data();
            if (!u.email || u.status === 'hold' || u.status === 'deactivated' || u.status === 'deleted') continue;
            const firstName = (u.name || 'Member').split(' ')[0];
            try {
                await sendEmailDirect({
                    toEmail: u.email,
                    subject: '✨ Happy New Year 2027 from 53DBohraRishta — May Allah Bless Your Journey!',
                    htmlBody: getNewYear2027Template(firstName),
                });
                sentCount++;
            } catch {
                // Continue to next verified candidate
            }
        }

        return NextResponse.json({ success: true, sentCount, totalVerified: snap.size });
    } catch (error: any) {
        console.error('New Year 2027 email error:', error);
        return NextResponse.json({ error: error.message || 'Failed to send New Year emails' }, { status: 500 });
    }
}
