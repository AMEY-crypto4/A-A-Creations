// Hindi and Marathi versions of a few common templates. Marked as drafts: machine-quality wording the owner
// should read and correct before using with clients.
import type { TemplateSeed } from './template-seeds.ts';

export const LOCAL_SEEDS: TemplateSeed[] = [
  {
    key: 'follow_up_1_hi',
    title: 'Follow-up 1 (Hindi, draft)',
    category: 'follow_up',
    channel: 'whatsapp',
    purpose: 'marketing',
    language: 'hi',
    draft: true,
    body: 'नमस्ते {{contact.name}}, मैं {{owner.business}} से {{owner.name}}। {{contact.business}} की वेबसाइट के बारे में मेरे पिछले मैसेज पर फ़ॉलो-अप कर रहा हूँ। आप चाहें तो मैं मुफ़्त रिव्यू भेज सकता हूँ।'
  },
  {
    key: 'payment_reminder_hi',
    title: 'Payment reminder (Hindi, draft)',
    category: 'payment',
    channel: 'whatsapp',
    purpose: 'service',
    language: 'hi',
    draft: true,
    body: 'नमस्ते {{contact.name}}, इनवॉइस {{invoice.number}} ({{invoice.total}}) की नियत तारीख {{invoice.due_date}} थी। बकाया राशि: {{invoice.balance}}। UPI QR और बैंक विवरण इनवॉइस पर हैं। अगर आपने भुगतान कर दिया है तो कृपया इस संदेश को अनदेखा करें। धन्यवाद! - {{owner.name}}'
  },
  {
    key: 'festive_diwali_hi',
    title: 'Diwali wishes (Hindi, draft)',
    category: 'festive',
    channel: 'whatsapp',
    purpose: 'marketing',
    language: 'hi',
    draft: true,
    body: '{{contact.name}}, आपको और आपके परिवार को दीपावली की हार्दिक शुभकामनाएँ! यह त्योहार {{contact.business}} के लिए ढेर सारी खुशियाँ लाए। - {{owner.name}}, {{owner.business}}'
  },
  {
    key: 'payment_reminder_mr',
    title: 'Payment reminder (Marathi, draft)',
    category: 'payment',
    channel: 'whatsapp',
    purpose: 'service',
    language: 'mr',
    draft: true,
    body: 'नमस्कार {{contact.name}}, इनव्हॉइस {{invoice.number}} ({{invoice.total}}) ची देय तारीख {{invoice.due_date}} होती. बाकी रक्कम: {{invoice.balance}}. UPI QR आणि बँक तपशील इनव्हॉइसवर आहेत. आपण पैसे भरले असल्यास कृपया या संदेशाकडे दुर्लक्ष करा. धन्यवाद! - {{owner.name}}'
  },
  {
    key: 'festive_diwali_mr',
    title: 'Diwali wishes (Marathi, draft)',
    category: 'festive',
    channel: 'whatsapp',
    purpose: 'marketing',
    language: 'mr',
    draft: true,
    body: '{{contact.name}}, आपणास व आपल्या कुटुंबियांना दिवाळीच्या हार्दिक शुभेच्छा! हा सण {{contact.business}} साठी आनंद आणि भरभराट घेऊन येवो. - {{owner.name}}, {{owner.business}}'
  },
  {
    key: 'customers_akshaya_mr',
    title: 'Akshaya Tritiya, jeweller to customers (Marathi, draft)',
    category: 'festive',
    channel: 'whatsapp',
    purpose: 'marketing',
    audience: 'customers',
    language: 'mr',
    draft: true,
    body: 'अक्षय्य तृतीयेच्या हार्दिक शुभेच्छा! सोन्याच्या खरेदीसाठी शुभ दिवस. नवीन कलेक्शन पाहण्यासाठी {{contact.business}} ला भेट द्या, किंवा इथे उत्तर द्या, आम्ही WhatsApp वर फोटो पाठवू. हे संदेश थांबवण्यासाठी STOP पाठवा.'
  }
];
