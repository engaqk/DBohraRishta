import { NextResponse } from 'next/server';
import { transporter, GMAIL_USER } from '@/lib/nodemailer';
import { isEmailBlocked, recordEmailFailure } from '@/lib/emailStatusServer';
import { adminDb } from '@/lib/firebase/admin';

export const dynamic = 'force-dynamic';


export async function POST(req: Request) {
    try {
        const { to, cc, bcc, subject, html } = await req.json();

        if (!to || !subject || !html) {
            return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
        }

        // 🛡️ Server-side guard: never send duplicate New Registration / Onboarding Started emails for already-verified candidates
        if ((subject.includes('New Registration') || subject.includes('Onboarding Started')) && adminDb && typeof adminDb.collection === 'function') {
            try {
                const emailMatch = String(html).match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
                if (emailMatch && emailMatch[0].toLowerCase() !== '53dbohrarishta@gmail.com') {
                    const candidateEmail = emailMatch[0].toLowerCase();
                    const snap = await adminDb.collection('users').where('email', '==', candidateEmail).limit(1).get();
                    if (!snap.empty) {
                        const uData = snap.docs[0].data();
                        if (uData.isItsVerified === true || uData.status === 'verified' || uData.status === 'approved') {
                            return NextResponse.json({ success: true, skipped: 'already_verified' });
                        }
                    }
                }
            } catch {}
        }

        if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
            console.error("Gmail credentials missing in .env. Email not sent.");
            return NextResponse.json({ error: 'Email service not configured on server' }, { status: 503 });
        }

        // 🛡️ Filter recipients based on block list
        const recipients = Array.isArray(to) ? to : [to];
        const activeRecipients: string[] = [];
        
        for (const email of recipients) {
            const blocked = await isEmailBlocked(email);
            if (!blocked || email.toLowerCase().trim() === '53dbohrarishta@gmail.com') {
                activeRecipients.push(email);
            } else {
                console.warn(`[NotifyAPI] Skipping blocked email: ${email}`);
            }
        }

        if (activeRecipients.length === 0) {
            console.log("[NotifyAPI] All recipients are blocked. Skipping send.");
            return NextResponse.json({ success: true, message: 'Recipients are on bounce blocklist' });
        }

        const mailOptions = {
            from: `"53DBohraRishta" <${process.env.GMAIL_USER}>`,
            to: activeRecipients.join(', '),
            cc: cc ? (Array.isArray(cc) ? cc.join(', ') : cc) : undefined,
            bcc: bcc ? (Array.isArray(bcc) ? bcc.join(', ') : bcc) : undefined,
            subject: subject,
            html: html,
        };

        try {
            const info = await transporter.sendMail(mailOptions);
            console.log('Email sent: ' + info.response);

            // 🔔 Simultaneous Real-Time Push Notification
            try {
                const { sendPushByEmail } = await import('@/lib/pushNotificationServer');
                const cleanBody = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
                const snippet = cleanBody.length > 120 ? cleanBody.slice(0, 120) + '...' : cleanBody;
                sendPushByEmail(activeRecipients, {
                    title: subject,
                    body: snippet || subject,
                    url: '/'
                }).catch(() => {});
            } catch (_) {}

            return NextResponse.json({ success: true, messageId: info.messageId });
        } catch (sendError: any) {
            // 📝 Record failure for each recipient if it's a delivery error
            const errorMsg = sendError?.message || 'SMTP Send Error';
            console.error("[NotifyAPI] SMTP Error:", errorMsg);
            
            for (const email of activeRecipients) {
                await recordEmailFailure(email, errorMsg);
            }
            
            throw sendError; // Re-throw to be caught by outer catch
        }
    } catch (error: any) {
        console.error("Error sending email via Gmail SMTP:", error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
