import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { sendEmailServer } from '@/lib/emailServiceServer';

export const dynamic = 'force-dynamic';

/**
 * Curated Profile, Photo Improvement & Rank #1 Tips Scheduler
 * Sends personalized tips every 2 days (48h) to each verified candidate.
 */
export async function GET() {
    try {
        if (!adminDb || typeof adminDb.collection !== 'function') {
            return NextResponse.json({ error: 'Admin DB unavailable' }, { status: 503 });
        }

        const twoDaysMs = 48 * 60 * 60 * 1000;
        const now = Date.now();

        const snap = await adminDb
            .collection('users')
            .where('isItsVerified', '==', true)
            .limit(100)
            .get();

        let sentCount = 0;

        for (const d of snap.docs) {
            const u = d.data();
            if (!u.email || u.status === 'hold' || u.status === 'deactivated' || u.status === 'deleted') continue;

            const lastSentMs = u.lastTipEmailAt ? new Date(u.lastTipEmailAt).getTime() : 0;
            if (lastSentMs && now - lastSentMs < twoDaysMs) continue;

            const firstName = (u.name || 'Member').split(' ')[0];
            const personalTips: string[] = [];

            if (!u.libasImageUrl || !u.extraImageUrl) {
                personalTips.push('📸 <strong>Photo Tip:</strong> Profiles with clear, well-lit photos in Libas-ul-Anwar receive up to 3x more interest requests.');
            } else {
                personalTips.push('📸 <strong>Photo Tip:</strong> Keep your primary photo fresh and clear with natural lighting so families feel confident connecting.');
            }

            if (!u.bio || u.bio.trim().length < 40) {
                personalTips.push('✍️ <strong>Bio Tip:</strong> Add 2–3 warm lines about your family values, career goals, and what you seek in a life partner.');
            }

            if (!u.compatibilityPolls || Object.keys(u.compatibilityPolls).length < 3) {
                personalTips.push('💡 <strong>Mindset Polls:</strong> Answer the Daily Compatibility Polls to unlock higher match scores with like-minded candidates.');
            }

            const htmlBody = `
                <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;border:1px solid #fecdd3;border-radius:16px;overflow:hidden;">
                    <div style="background:#881337;color:#ffffff;padding:24px;text-align:center;">
                        <h2 style="margin:0;font-size:20px;">✨ Curated Rishta &amp; Rank #1 Tips for ${firstName}</h2>
                        <p style="margin:6px 0 0;font-size:12px;color:#fde68a;">53DBohraRishta — Personalized Guidance</p>
                    </div>
                    <div style="padding:24px;background:#ffffff;color:#1f2937;font-size:14px;line-height:1.6;">
                        <p>Salam <strong>${firstName}</strong>,</p>
                        <p>Here are your curated tips to make your profile stand out and attract more meaningful Rishta interests:</p>
                        <ul style="padding-left:18px;">
                            ${personalTips.map((tip) => `<li style="margin-bottom:10px;">${tip}</li>`).join('')}
                        </ul>
                        <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:12px;padding:16px;margin-top:16px;">
                            <p style="margin:0 0 6px;font-weight:bold;color:#92400e;">🏆 How to Rank #1 in Discovery:</p>
                            <p style="margin:0;font-size:13px;color:#78350f;">
                                1. <strong>Stay Active:</strong> Online &amp; recently active candidates are automatically shown at the very top of Discovery.<br/>
                                2. <strong>Complete 100% Biodata:</strong> Fill in Jamaat, Education, Occupation &amp; Family details.<br/>
                                3. <strong>Respond Promptly:</strong> Replying quickly to interests boosts your profile visibility.
                            </p>
                        </div>
                        <div style="text-align:center;margin-top:24px;">
                            <a href="https://www.53dbohrarishta.in/" style="background:#881337;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:10px;font-weight:bold;display:inline-block;">
                                Update My Profile &amp; Rank #1
                            </a>
                        </div>
                    </div>
                </div>
            `;

            try {
                await sendEmailServer({
                    toEmail: u.email,
                    subject: `✨ ${firstName}, Your Curated Rishta & Rank #1 Profile Tips — 53DBohraRishta`,
                    htmlBody,
                });
                await adminDb.collection('users').doc(d.id).update({
                    lastTipEmailAt: new Date().toISOString(),
                });
                sentCount++;
            } catch {
                // Continue to next candidate
            }
        }

        return NextResponse.json({ success: true, sentCount });
    } catch (error: any) {
        console.error('Profile tips cron error:', error);
        return NextResponse.json({ error: error.message || 'Failed to send profile tips' }, { status: 500 });
    }
}
