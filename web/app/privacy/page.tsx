"use client";

import { Clock, EyeOff, Lock, Trash2, UserRound, Server } from "lucide-react";
import Link from "next/link";
import { InfoPage } from "@/components/InfoPage";
import { useLanguage } from "@/components/Preferences";

export default function Privacy() {
  const { t } = useLanguage();
  const items = [
    { Icon: EyeOff, title: t("Private numbers are hidden first", "تُحجب الأرقام الخاصة أولاً"), body: t("Emirates ID numbers, phone numbers, emails and long reference numbers are removed from your message before it is saved or read by any model.", "تُزال أرقام الهوية الإماراتية والهواتف والبريد الإلكتروني وأرقام المراجع الطويلة من رسالتك قبل حفظها أو قراءتها بأي نموذج.") },
    { Icon: UserRound, title: t("What is kept", "ما الذي يُحفظ"), body: t("The cleaned message, the appointment details you confirmed, your name if you added one, and what Ishara did for the request.", "الرسالة بعد الحجب، وتفاصيل الموعد التي أكدتها، واسمك إن أضفته، وما قامت به إشارة لطلبك.") },
    { Icon: Lock, title: t("Who sees it", "من يراه"), body: t("You, through your private link. Interpreters see only the place, time, visit type and a short briefing, never your message. Coordinators see requests after signing in.", "أنت عبر رابطك الخاص. يرى المترجمون المكان والوقت ونوع الزيارة وملخصاً قصيراً فقط، ولا يرون رسالتك. يرى المنسقون الطلبات بعد تسجيل الدخول.") },
    { Icon: Clock, title: t("How long", "إلى متى"), body: t("Everything about a request is deleted automatically 30 days after the visit. Only anonymous counts remain.", "يُحذف كل ما يخص الطلب تلقائياً بعد 30 يوماً من الزيارة. تبقى الأعداد المجهولة فقط.") },
    { Icon: Trash2, title: t("Delete it now", "احذفه الآن"), body: t("Open your request page and choose Delete my request. This cancels the booking and removes your message, name and history at once.", "افتح صفحة طلبك واختر «احذف طلبي». يلغي ذلك الحجز ويحذف رسالتك واسمك وسجل الطلب فوراً.") },
    { Icon: Server, title: t("Where it is processed", "أين تتم المعالجة"), body: t("This prototype runs on cloud servers outside the UAE and uses fictional data. A real pilot would keep data and model processing in the UAE.", "يعمل هذا النموذج الأولي على خوادم سحابية خارج الإمارات ويستخدم بيانات خيالية. أي تجربة حقيقية ستُبقي البيانات والمعالجة داخل الإمارات.") },
  ];
  return <InfoPage>
    <h1>{t("Your privacy", "خصوصيتك")}</h1>
    <p className="info-lede">{t("Appointment messages can hold sensitive details. This is what Ishara does with yours.", "قد تحتوي رسائل المواعيد على تفاصيل حساسة. هذا ما تفعله إشارة برسالتك.")}</p>
    <ul className="info-list">{items.map(({ Icon, title, body }) => <li key={title}><span className="info-icon" aria-hidden><Icon size={18} /></span><div><h2>{title}</h2><p>{body}</p></div></li>)}</ul>
    <p className="info-foot"><Link href="/evidence">{t("See how well redaction is tested", "اطّلع على نتائج اختبار الحجب")}</Link></p>
  </InfoPage>;
}
