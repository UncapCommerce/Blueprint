// Cloudflare Worker entry point. Routes the portal, admin, discovery, and
// blueprint APIs, then falls through to Workers Static Assets. Blueprint
// viewing sessions are minted from the admin or portal cookie via
// /api/admin/bp-token (see the Gate in each blueprint's index.html) — the
// old per-blueprint email passcode was retired when the portal shipped.
//
//   POST /api/auth/sign  →  { token, name, title }
//     Records an Approve & kickoff signature. Persists a record to KV
//     under signature:<blueprintId>:<token> with a 1-year TTL, and emails
//     denis@uncap.com with the signer's name, title, email, timestamp,
//     IP, and user-agent. Admin sessions skip both the KV write and the
//     email; self-test sessions (logged-in email = NOTIFY_EMAIL) write
//     the record but skip the email.
//
//   POST /api/auth/my-signature  →  { token }
//     Returns the caller's own signature record, if any, keyed by their
//     exact session token — lets a client who just signed download their
//     own signed copy without needing admin/self-test privileges.

import { EmailMessage } from "cloudflare:email";
import { buildDiscoveryProfile, buildDiscoveryProfileWithAI, STOCK_SEARCH_TOKEN } from "./discovery-profile.js";
import { prefillAnswersFromDoc, prefillAnswersFromTranscript, b64ToBytes } from "./discovery-prefill.js";
import { QUESTION_CATALOG } from "./discovery-questions.js";
import { buildBlueprintContent } from "./blueprint-content.js";
import { buildBlueprintSite } from "./blueprint-site.js";
import { applyAttioEvents, attioMirror, attioWebhookSecret, ensureAttioWebhook, findCompanies, findPeople, syncAttio, syncNewAttio } from "./attio-sync.js";
import { INCENTIVE_TYPES, incentivesConfig, loadLeads, searchContacts, getContact, addContactPhone, normalizePhone, quoNumbers, quoSend, quoThread, sendTremendousReward, tremendousCancel, tremendousRewardLink, tremendousRewards, tremendousSetup } from "./incentives.js";

const CODE_TTL_SECONDS       = 10 * 60;             // 10 minutes
const SESSION_TTL_SECONDS    = 2 * 60 * 60;         // 2 hours (client blueprint sessions)
const ACCESS_LOG_TTL_SECONDS = 180 * 24 * 60 * 60;  // 180 days (access-log PII: email/IP/geo/UA)
const MAX_CODE_ATTEMPTS      = 5;                   // wrong-code guesses before a code is burned

// The master Terms of Service template every newly created blueprint
// seeds from (see handleAdminCreateBlueprint). Edited the same way as any
// other blueprint's TOS, via the dashboard's TOS button.
const TOS_TEMPLATE_BLUEPRINT_ID = 'anatomywarehouse';

// Blueprints whose live sign modal/print MSA already renders with custom
// clause text (hardcoded in that blueprint's own BPApproveButton via
// UncapMSA's `terms` prop) that ISN'T reflected in DEFAULT_MSA_SECTIONS
// below. The dashboard TOS editor warns before overwriting these, since
// the generic default text doesn't match what's actually live for them.
const BLUEPRINTS_WITH_HARDCODED_TERMS = ['elevateoralcare'];

// Standard MSA clauses 1-25 as plain-text sections, matching UncapMSA.jsx's
// MSA_BODY_HTML with every `terms` override at its default value. This is
// what the dashboard's TOS editor pre-fills for a blueprint that has never
// had a custom TOS saved — so admins always see full, real content to
// edit, never a blank box. Saving writes these (edited or not) as that
// blueprint's explicit override; until saved, nothing about the live site
// changes; each blueprint keeps rendering its own terms exactly as today.
// Each section's `items` breaks out every lettered/numbered sub-point
// (2.1, (a), (b), ...) as its own independently editable entry, instead
// of one big blob of text per section. `label` is blank for a section
// that's just a single paragraph with no sub-points.
const DEFAULT_MSA_SECTIONS = [
  { num: '1', title: 'Services', items: [
    { label: '', body: 'Service Provider shall provide to Customer the services (the "Services") set out in one or more statements of work to be issued by Customer and accepted by Service Provider (each, a "Statement of Work"). The initial accepted Statement of Work is attached hereto as Exhibit A. Additional Statements of Work shall be deemed issued and accepted only if signed by the Service Provider Contract Manager and the Customer Contract Manager, appointed pursuant to Section 2.1(a) and Section 3.1, respectively.' },
  ] },
  { num: '2', title: 'Service Provider Obligations', items: [
    { label: '', body: 'Service Provider shall:' },
    { label: '2.1', body: 'Designate employees or contractors that it determines, in its sole discretion, to be capable of filling the following positions:' },
    { label: '(a)', body: 'A primary contact to act as its authorized representative with respect to all matters pertaining to this Agreement (the "Service Provider Contract Manager").' },
    { label: '(b)', body: 'A number of employees or contractors that it deems sufficient to perform the Services set out in each Statement of Work (collectively, with the Service Provider Contract Manager, "Provider Representatives").' },
  ] },
  { num: '3', title: 'Customer Obligations', items: [
    { label: '', body: 'Customer shall:' },
    { label: '3.1', body: 'Designate one of its employees or agents to serve as its primary contact with respect to this Agreement and to act as its authorized representative with respect to matters pertaining to this Agreement (the "Customer Contract Manager"), with such designation to remain in force unless and until a successor Customer Contract Manager is appointed.' },
    { label: '3.2', body: 'Require that the Customer Contract Manager respond promptly to any reasonable requests from Service Provider for instructions, information, or approvals required by Service Provider to provide the Services.' },
    { label: '3.3', body: 'Cooperate with Service Provider in its performance of the Services as required to enable Service Provider to provide the Services.' },
    { label: '3.4', body: 'Take all steps necessary, including obtaining any required licenses or consents, to prevent Customer caused delays in Service Provider\'s provision of the Services.' },
  ] },
  { num: '4', title: 'Fees and Expenses', items: [
    { label: '4.1', body: 'In consideration of the provision of the Services by the Service Provider and the rights granted to Customer under this Agreement, Customer shall pay the fees set out in the applicable Statement of Work. Payment to Service Provider of such fees and the reimbursement of expenses pursuant to this Section 4 shall constitute payment in full for the performance of the Services. Unless otherwise provided in the applicable Statement of Work, said fee will be payable upon receipt by the Customer of an invoice from Service Provider but in no event more than ten (10) days after completion of the Services performed pursuant to the applicable Statement of Work.' },
    { label: '4.2', body: 'Customer shall reimburse Service Provider for all reasonable expenses incurred in accordance with the Statement of Work upon receipt by the Customer of an invoice from Service Provider accompanied by receipts and reasonable supporting documentation.' },
    { label: '4.3', body: 'Customer shall be responsible for all sales, use, and excise taxes, and any other similar taxes, duties, and charges of any kind imposed by any federal, state, or local governmental entity on any amounts payable by Customer hereunder; provided, that in no event shall Customer pay or be responsible for any taxes imposed on, or with respect to, Service Provider\'s income, revenues, gross receipts, personnel, or real or personal property, or other assets.' },
    { label: '4.4', body: 'Except for invoiced payments that the Customer has successfully disputed, all late payments shall bear interest at the lesser of (a) the rate of 1.5% per month and (b) the highest rate permissible under applicable law, calculated daily and compounded monthly. Customer shall also reimburse Service Provider for all costs incurred in collecting any late payments, including, without limitation, attorneys\' fees and costs. In addition to all other remedies available under this Agreement or at law (which Service Provider does not waive by the exercise of any rights hereunder), Service Provider shall be entitled to suspend the provision of any Services if the Customer fails to pay any invoices when due hereunder and such failure continues for ten (10) days following written notice thereof.' },
    { label: '4.5', body: 'All rights and ownership to all documents, work product, and other materials that are delivered to Customer under this Agreement or prepared by or on behalf of the Service Provider in the course of performing the Services (collectively, the "Deliverables") shall be transferred to Customer only after Customer has paid off all payments, fees, and expenses under this Agreement.' },
  ] },
  { num: '5', title: 'Limited Warranty and Limitation of Liability', items: [
    { label: '5.1', body: 'Service Provider warrants that it shall perform the Services:' },
    { label: '(a)', body: 'In accordance with the terms and subject to the conditions set out in the respective Statement of Work and this Agreement.' },
    { label: '(b)', body: 'Using personnel of commercially reasonable skill, experience, and qualifications.' },
    { label: '(c)', body: 'In a timely, workmanlike, and professional manner in accordance with generally recognized industry standards for similar services.' },
    { label: '5.2', body: 'Service Provider\'s sole and exclusive liability and Customer\'s sole and exclusive remedy for breach of this warranty shall be as follows:' },
    { label: '(a)', body: 'Service Provider shall use reasonable commercial efforts to promptly cure any such breach; provided, that if Service Provider cannot cure such breach within a reasonable time, but no more than thirty (30) days after Customer\'s written notice of such breach, Customer may, at its option, terminate the Agreement by serving written notice of termination in accordance with Section 8.2.' },
    { label: '(b)', body: 'In the event the Agreement is terminated pursuant to Section 5.2 above, Service Provider shall within thirty (30) days after the effective date of termination, refund to Customer any fees paid by the Customer as of the date of termination for the Services or Deliverables (as defined in Section 6 below), less a deduction equal to the fees for receipt or use of such Deliverables or Services up to and including the date of termination on a pro rated basis.' },
    { label: '(c)', body: 'The foregoing remedy shall not be available unless Customer provides written notice of such breach within ten (10) days after delivery of such Services or Deliverables to Customer.' },
    { label: '5.3', body: 'SERVICE PROVIDER MAKES NO WARRANTIES EXCEPT FOR THAT PROVIDED IN SECTION 5.1, ABOVE. ALL OTHER WARRANTIES, EXPRESS AND IMPLIED, ARE EXPRESSLY DISCLAIMED.' },
  ] },
  { num: '6', title: 'Intellectual Property', items: [
    { label: '', body: 'All intellectual property rights, including copyrights, patents, patent disclosures, and inventions (whether patentable or not), trademarks, service marks, trade secrets, know how, and other confidential information, trade dress, trade names, logos, corporate names, and domain names, together with all of the goodwill associated therewith, derivative works, and all other rights (collectively, "Intellectual Property Rights") (except for any Confidential Information of Customer or customer materials) shall be owned by Customer. Customer hereby grants Service Provider a license to use all Intellectual Property Rights in the Deliverables free of additional charge and on a non exclusive, non transferable, non sublicensable, fully paid up, royalty free, and perpetual basis to the extent necessary to enable Service Provider to make reasonable use of the Deliverables and the Services for the sole purpose of reproducing, publishing, and displaying the Deliverables in Service Provider\'s portfolios and websites, in galleries, design periodicals, and other media or exhibits for the purposes of recognition of creative excellence or professional advancement, and to be credited with authorship of the Deliverables in connection with such uses.' },
  ] },
  { num: '7', title: 'Confidentiality', items: [
    { label: '', body: 'From time to time during the Term of this Agreement, either Party (as the "Disclosing Party") may disclose or make available to the other Party (as the "Receiving Party"), non public, proprietary, and confidential information of Disclosing Party that, if disclosed in writing or other tangible form is clearly labeled as "confidential," or if disclosed orally, is identified as confidential when disclosed and within ten (10) days thereafter, is summarized in writing and confirmed as confidential ("Confidential Information"); provided, however, that Confidential Information does not include any information that: (a) is or becomes generally available to the public other than as a result of Receiving Party\'s breach of this Section 7; (b) is or becomes available to the Receiving Party on a non confidential basis from a third party source, provided that such third party is not and was not prohibited from disclosing such Confidential Information; (c) was in Receiving Party\'s possession prior to Disclosing Party\'s disclosure hereunder; or (d) was or is independently developed by Receiving Party without using any Confidential Information. The Receiving Party shall: (x) protect and safeguard the confidentiality of the Disclosing Party\'s Confidential Information with at least the same degree of care as the Receiving Party would use to protect its own Confidential Information, but in no event with less than a commercially reasonable degree of care; (y) not use the Disclosing Party\'s Confidential Information, or permit it to be accessed or used, for any purpose other than to exercise its rights or perform its obligations under this Agreement; and (z) not disclose any such Confidential Information to any person or entity, except to the Receiving Party\'s Group who need to know the Confidential Information to assist the Receiving Party, or act on its behalf, to exercise its rights or perform its obligations under this Agreement.' },
    { label: '', body: 'If the Receiving Party is required by applicable law or legal process to disclose any Confidential Information, it shall, prior to making such disclosure, use commercially reasonable efforts to notify Disclosing Party of such requirements to afford Disclosing Party the opportunity to seek, at Disclosing Party\'s sole cost and expense, a protective order or other remedy. For purposes of this Section 7 and Section 8.4 only, Receiving Party\'s Group shall mean the Receiving Party\'s affiliates and its or their employees, officers, directors, shareholders, partners, members, managers, agents, independent contractors, service providers, sublicensees, subcontractors, attorneys, accountants, and financial advisors.' },
  ] },
  { num: '8', title: 'Term, Termination, and Survival', items: [
    { label: '8.1', body: 'This Agreement shall commence as of the Effective Date and shall continue thereafter until the completion of the Services under all Statements of Work, unless sooner terminated pursuant to Section 8.2 or Section 8.3.' },
    { label: '8.2', body: 'Either Party may terminate this Agreement, effective upon written notice to the other Party (the "Defaulting Party"), if the Defaulting Party:' },
    { label: '(a)', body: 'Materially breaches this Agreement, and such breach is incapable of cure, or with respect to a breach capable of cure, the Defaulting Party does not cure such breach within ten (10) days after receipt of written notice of such breach.' },
    { label: '(b)', body: 'Becomes insolvent or admits its inability to pay its debts generally as they become due.' },
    { label: '(c)', body: 'Becomes subject, voluntarily or involuntarily, to any proceeding under any domestic or foreign bankruptcy or insolvency law, which is not fully stayed within seven (7) business days or is not dismissed or vacated within forty five (45) business days after filing.' },
    { label: '(d)', body: 'Is dissolved or liquidated or takes any corporate action for such purpose.' },
    { label: '(e)', body: 'Makes a general assignment for the benefit of creditors.' },
    { label: '(f)', body: 'Has a receiver, trustee, custodian, or similar agent appointed by order of any court of competent jurisdiction to take charge of or sell any material portion of its property or business.' },
    { label: '8.3', body: 'Notwithstanding anything to the contrary in Section 8.2(a), Service Provider may terminate this Agreement before the expiration date of the Term on written notice if Customer fails to pay any amount when due hereunder and such failure continues for three (3) days after Customer\'s receipt of written notice of nonpayment.' },
    { label: '8.4', body: 'Notwithstanding anything to the contrary in Sections 8.2(a) and 8.3, either party may terminate this Agreement at any time and for any reason on thirty (30) days prior written notice to the other Party. If Customer terminates this Agreement under this Section 8.4, Customer shall within three (3) days pay Service Provider for all service performed through the date of termination. Service Provider shall have no obligation to continue performing any service pursuant to this Agreement or any Statement of Work upon receipt of notice from Customer pursuant to this Section 8.4.' },
    { label: '8.5', body: 'Service Provider shall, at Customer\'s reasonable discretion, complete any work assigned or scheduled during the notice period in accordance with the terms and conditions of this Agreement.' },
    { label: '8.6', body: 'If Service Provider determines that Customer\'s personnel or contractors are not completing Customer\'s responsibilities as described in the applicable Statement of Work timely or accurately, Service Provider shall promptly notify the Customer Contract Manager for such Statement of Work, but in no event more than thirty (30) calendar days from the date of such determination. Service Provider shall bear no liability or otherwise be responsible for delays in the provision of the Services or Deliverables occasioned by Customer\'s failure to complete Customer\'s responsibilities or adhere to a Customer schedule which were brought to the attention of the Customer Contract Manager on a timely basis. In the event of any delay in Customer\'s performance of any of the obligations set forth in this Agreement or any Statement of Work or any other delays caused by Customer, Service Provider reserves the right to adjust, as reasonably necessary to accommodate such delays, the milestones, fees, and date(s) set forth in this Agreement or any Statement of Work or elect to terminate this Agreement pursuant to Section 8.' },
  ] },
  { num: '9', title: 'Limitation of Liability', items: [
    { label: '9.1', body: 'IN NO EVENT SHALL SERVICE PROVIDER BE LIABLE TO CUSTOMER OR TO ANY THIRD PARTY FOR ANY LOSS OF USE, REVENUE, OR PROFIT OR LOSS OF DATA OR DIMINUTION IN VALUE, OR FOR ANY CONSEQUENTIAL, INCIDENTAL, INDIRECT, EXEMPLARY, SPECIAL, OR PUNITIVE DAMAGES WHETHER ARISING OUT OF BREACH OF CONTRACT, TORT (INCLUDING NEGLIGENCE), OR OTHERWISE, REGARDLESS OF WHETHER SUCH DAMAGE WAS FORESEEABLE AND WHETHER OR NOT SERVICE PROVIDER HAS BEEN ADVISED OF THE POSSIBILITY OF SUCH DAMAGES, AND NOTWITHSTANDING THE FAILURE OF ANY AGREED OR OTHER REMEDY OF ITS ESSENTIAL PURPOSE.' },
    { label: '9.2', body: 'IN NO EVENT SHALL SERVICE PROVIDER\'S AGGREGATE LIABILITY ARISING OUT OF OR RELATED TO THIS AGREEMENT, WHETHER ARISING OUT OF OR RELATED TO BREACH OF CONTRACT, TORT (INCLUDING NEGLIGENCE), OR OTHERWISE, EXCEED TWO (2) TIMES THE AGGREGATE AMOUNTS PAID OR PAYABLE TO SERVICE PROVIDER PURSUANT TO THE APPLICABLE STATEMENT OF WORK PERIOD PRECEDING THE EVENT GIVING RISE TO THE CLAIM.' },
  ] },
  { num: '10', title: 'Indemnity', items: [
    { label: '', body: 'Customer hereby agrees to defend, indemnify, and hold Service Provider and its members, managers, officers, employees, and agents harmless from and against any and all claims, demands, losses, damages, costs, liabilities, claims, or other charges, absolute or contingent, matured or unmatured, known or unknown, and any and all expenses incurred (including, but not limited to, attorney\'s fees and court costs) by such party in connection with or arising out of (i) Customer\'s breach of this Agreement or alleged breach of any Statement of Work and (ii) any action, suit, or proceeding by a third party relating to the subject matter of this Agreement.' },
  ] },
  { num: '11', title: "Attorney's Fees and Costs", items: [
    { label: '', body: "Service Provider shall be entitled to recover from Customer all costs and expenses, including without limitation, reasonable attorneys' fees and paralegals' fees, incurred by Service Provider in connection with Service Provider's enforcing any of its rights and remedies under this Agreement and any Statement of Work." },
  ] },
  { num: '12', title: 'Entire Agreement', items: [
    { label: '', body: 'This Agreement, including and together with any related Statements of Work, exhibits, schedules, attachments, and appendices, constitutes the sole and entire agreement of the Parties with respect to the subject matter contained herein, and supersedes all prior and contemporaneous understandings, agreements, representations, and warranties, both written and oral, regarding such subject matter. The parties acknowledge and agree that if there is any conflict between the terms and conditions of this Agreement and the terms and conditions of any Statement of Work, the terms and conditions of this Agreement shall supersede and control.' },
  ] },
  { num: '13', title: 'Notices', items: [
    { label: '', body: 'All notices, requests, consents, claims, demands, waivers, and other communications under this Agreement (each, a "Notice", and with the correlative meaning "Notify") must be in writing and addressed to the other Party at its address set forth below (or to such other address that the receiving Party may designate from time to time in accordance with this Section). Unless otherwise agreed herein, all Notices must be delivered by personal delivery, nationally recognized overnight courier, or certified or registered mail (in each case, return receipt requested, postage prepaid) and electronic mail. Except as otherwise provided in this Agreement, a Notice is effective only (a) on receipt by the receiving Party; and (b) if the Party giving the Notice has complied with the requirements of this Section 13.' },
    { label: 'Notice to Customer', body: 'At the address set forth for Customer in the accompanying Statement of Work.' },
    { label: 'Notice to Service Provider', body: 'Uncap, Inc, c/o Denis Dyli, 8770 West Bryn Mawr Ave, Suite 1300, Chicago, IL 60631.' },
    { label: 'With a copy to', body: 'Genc Arifi, E: info@gencarifi.com, P: (630) 636-1955.' },
  ] },
  { num: '14', title: 'Non Solicitation of Employees', items: [
    { label: '', body: 'The Customer understands and acknowledges that the Service Provider has expended and continues to expend significant time and expense in recruiting and training its employees and that the loss of employees would cause significant and irreparable harm to the Service Provider. The Customer agrees and covenants not to directly or indirectly solicit, hire, or recruit for their own benefit or the benefit of any other person, or so attempt to solicit, hire, or recruit, any employee of the Service Provider ("Covered Employee"), or induce any Covered Employee to terminate their employment for 24 months immediately following the termination of this Agreement, regardless of the reason for the termination, whether voluntary or involuntary ("Restricted Period").' },
    { label: '', body: 'This non solicitation provision explicitly covers all forms of oral, written, or electronic communication, including, but not limited to, communications by email, regular mail, express mail, telephone, fax, instant message, and social media, including, but not limited to, Facebook, LinkedIn, Instagram, and X, and any other social media platform, whether or not in existence at the time of entering into this Agreement.' },
  ] },
  { num: '15', title: 'Severability', items: [
    { label: '', body: 'If any term or provision of this Agreement is found by a court of competent jurisdiction to be invalid, illegal, or unenforceable in any jurisdiction, such invalidity, illegality, or unenforceability shall not affect any other term or provision of this Agreement or invalidate or render unenforceable such term or provision in any other jurisdiction.' },
  ] },
  { num: '16', title: 'Amendments', items: [
    { label: '', body: 'No amendment to or modification of or rescission, termination, or discharge of this Agreement is effective unless it is in writing, identified as an amendment to or rescission, termination, or discharge of this Agreement, and signed by an authorized representative of each Party.' },
  ] },
  { num: '17', title: 'Waiver', items: [
    { label: '', body: 'No waiver by any Party of any of the provisions of this Agreement shall be effective unless explicitly set forth in writing and signed by the Party so waiving. Except as otherwise set forth in this Agreement, no failure to exercise, or delay in exercising, any right, remedy, power, or privilege arising from this Agreement shall operate or be construed as a waiver thereof, nor shall any single or partial exercise of any right, remedy, power, or privilege hereunder preclude any other or further exercise thereof or the exercise of any other right, remedy, power, or privilege.' },
  ] },
  { num: '18', title: 'Assignment', items: [
    { label: '', body: 'Customer shall not assign, transfer, delegate, or subcontract any of its rights or delegate any of its obligations under this Agreement without the prior written consent of Service Provider. Any purported assignment or delegation in violation of this Section 18 shall be null and void. No assignment or delegation shall relieve the Customer of any of its obligations under this Agreement. Service Provider may assign any of its rights or delegate any of its obligations to any affiliate or to any person acquiring all or substantially all of Service Provider\'s assets without Customer\'s consent.' },
  ] },
  { num: '19', title: 'Successors and Assigns', items: [
    { label: '', body: 'This Agreement is binding on and inures to the benefit of the Parties to this Agreement and their respective permitted successors and permitted assigns.' },
  ] },
  { num: '20', title: 'Relationship of the Parties', items: [
    { label: '', body: 'The relationship between the Parties is that of independent contractors. The details of the method and manner for performance of the Services by Service Provider shall be under its own control, Customer being interested only in the results thereof. The Service Provider shall be solely responsible for supervising, controlling, and directing the details and manner of the completion of the Services. Nothing in this Agreement shall give the Customer the right to instruct, supervise, control, or direct the details and manner of the completion of the Services. The Services must meet the Customer\'s final approval and shall be subject to the Customer\'s general right of inspection throughout the performance of the Services and to secure satisfactory final completion. Nothing contained in this Agreement shall be construed as creating any agency, partnership, joint venture, or other form of joint enterprise, employment, or fiduciary relationship between the Parties, and neither Party shall have authority to contract for or bind the other Party in any manner whatsoever.' },
  ] },
  { num: '21', title: 'No Third Party Beneficiaries', items: [
    { label: '', body: 'This Agreement benefits solely the Parties to this Agreement and their respective permitted successors and assigns and nothing in this Agreement, express or implied, confers on any other person or entity any legal or equitable right, benefit, or remedy of any nature whatsoever under or by reason of this Agreement.' },
  ] },
  { num: '22', title: 'Choice of Law', items: [
    { label: '', body: 'This Agreement and all related documents including all exhibits attached hereto, and all matters arising out of or relating to this Agreement, whether sounding in contract, tort, or statute, are governed by, and construed in accordance with, the laws of the State of Illinois, United States of America, without giving effect to the conflict of laws provisions thereof to the extent such principles or rules would require or permit the application of the laws of any jurisdiction other than those of the State of Illinois.' },
  ] },
  { num: '23', title: 'Choice of Forum', items: [
    { label: '', body: 'Each Party irrevocably and unconditionally agrees that it will not commence any action, litigation, or proceeding of any kind whatsoever against the other Party in any way arising from or relating to this Agreement, including all exhibits, schedules, attachments, and appendices attached to this Agreement, and all contemplated transactions, including, but not limited to, contract, equity, tort, fraud, and statutory claims, in any forum other than in courts having situs within Cook County, Illinois, and any local, state, or federal court located within Cook County, Illinois. Each Party irrevocably and unconditionally submits to the exclusive jurisdiction of such courts and agrees to bring any such action, litigation, or proceeding only in courts having situs in Cook County, Illinois. Each Party further waives any right it may have to transfer venue of any such action or proceeding. Each Party agrees that a final judgment in any such action, litigation, or proceeding is conclusive and may be enforced in other jurisdictions by suit on the judgment or in any other manner provided by law.' },
  ] },
  { num: '24', title: 'Waiver of Jury Trial', items: [
    { label: '', body: 'EACH PARTY ACKNOWLEDGES THAT ANY CONTROVERSY THAT MAY ARISE UNDER THIS AGREEMENT, INCLUDING EXHIBITS, SCHEDULES, ATTACHMENTS, AND APPENDICES ATTACHED TO THIS AGREEMENT, IS LIKELY TO INVOLVE COMPLICATED AND DIFFICULT ISSUES AND, THEREFORE, EACH SUCH PARTY IRREVOCABLY AND UNCONDITIONALLY WAIVES ANY RIGHT IT MAY HAVE TO A TRIAL BY JURY IN RESPECT OF ANY LEGAL ACTION ARISING OUT OF OR RELATING TO THIS AGREEMENT, INCLUDING ANY EXHIBITS, SCHEDULES, ATTACHMENTS, OR APPENDICES ATTACHED TO THIS AGREEMENT, OR THE TRANSACTIONS CONTEMPLATED HEREBY.' },
  ] },
  { num: '25', title: 'Counterparts', items: [
    { label: '', body: 'This Agreement may be executed in counterparts, each of which is deemed an original, but all of which together are deemed to be one and the same agreement.' },
  ] },
];

// The one true domain going forward. blueprint.uncap.com stays attached
// to this same Worker (see wrangler.toml) purely so old links — some
// already signed by real clients — 301 to their new home here instead of
// breaking.
const GO_HOST = 'go.uncap.com';

// Geo-fence: the whole app, admin included, serves the USA and Canada only.
// Cloudflare sets request.cf on every production request; it is absent only
// in local tooling, which is left open.
const GEO_ALLOWED = new Set(['US', 'CA']);
function geoBlocked(request) {
  const cf = request.cf;
  return !!cf && !GEO_ALLOWED.has((cf.country || '').toUpperCase());
}

// Old blueprint links were bare /<Brand>/... (e.g. /Mitutoyo/). New ones
// are /blueprint/<id>/... (e.g. /blueprint/mitutoyo/). Returns the new
// path if `pathname` matches a known blueprint's old dir, else null.
function legacyBlueprintRedirectPath(pathname) {
  const m = pathname.match(/^\/([A-Za-z0-9-]+)(\/.*)?$/);
  if (!m) return null;
  const entry = BLUEPRINT_REGISTRY.find((b) => b.dir === m[1]);
  if (!entry) return null;
  return `/blueprint/${entry.id}${m[2] || '/'}`;
}

export default {
  // Cron (wrangler.toml [triggers], every minute): keep Go's copy of Attio
  // fresh so every picker reads from Go. New records each minute; a full
  // re-check (and the webhook registration, once) every 10th minute.
  async scheduled(event, env, ctx) {
    if (!env.ATTIO_API_KEY) return;
    // Only one cron fires per minute, so the full sync needs no KV lock; the
    // webhook check runs hourly.
    const min = new Date(event.scheduledTime).getUTCMinutes();
    const run = min % 10 === 0
      ? syncAttio(env).then(() => (min === 0 ? ensureAttioWebhook(env, 'https://go.uncap.com') : null))
      : syncNewAttio(env);
    ctx.waitUntil(run.catch((err) => console.error('attio sync', err.message)));
  },
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // The only exception: the two signed webhooks (Attio sends from outside
    // North America). They act on nothing without Attio's signature or
    // Quo's secret token.
    const signedWebhook = request.method === 'POST' && (url.pathname === '/api/attio/webhook' || url.pathname === '/api/quo/webhook');
    if (geoBlocked(request) && !signedWebhook) {
      return withSecurityHeaders(new Response(
        '<!doctype html><meta charset="utf-8"><title>Unavailable</title><p style="font:16px system-ui;margin:40px">This service is not available in your region.</p>',
        { status: 403, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } }
      ), url);
    }

    // Redirect anything hitting the old domain, and any old-style bare
    // /<Brand>/ path even if it somehow reaches the new domain, to their
    // go.uncap.com home — new-style /blueprint/<id>/ for blueprint pages,
    // same path otherwise (admin dashboard, /build, etc. all live here
    // unchanged, just under the new host).
    if (request.method === 'GET' || request.method === 'HEAD') {
      const legacyPath = legacyBlueprintRedirectPath(url.pathname);
      if (url.hostname !== GO_HOST || legacyPath || url.protocol === 'http:') {
        const dest = new URL(url.toString());
        dest.protocol = 'https:';
        dest.hostname = GO_HOST;
        dest.port = '';
        if (legacyPath) dest.pathname = legacyPath;
        if (dest.toString() !== url.toString()) {
          return Response.redirect(dest.toString(), 301);
        }
      }
    } else if (url.hostname !== GO_HOST || legacyBlueprintRedirectPath(url.pathname)) {
      // Non-GET traffic has no business on the legacy host or the old
      // bare-brand paths; refuse it instead of falling through to assets.
      return withSecurityHeaders(new Response('Method Not Allowed', { status: 405 }));
    }

    if (url.pathname === '/api/auth/sign' && request.method === 'POST') {
      return handleSign(request, env, ctx);
    }
    if (url.pathname === '/api/quo/webhook' && request.method === 'POST') {
      return handleQuoWebhook(request, env);
    }
    if (url.pathname === '/api/attio/webhook' && request.method === 'POST') {
      return handleAttioWebhook(request, env, ctx);
    }
    if (url.pathname === '/api/auth/session' && request.method === 'POST') {
      return handleSession(request, env);
    }
    if (url.pathname === '/api/auth/admin/access-log' && request.method === 'POST') {
      return handleAccessLog(request, env);
    }
    if (url.pathname === '/api/auth/my-signature' && request.method === 'POST') {
      return handleMySignature(request, env);
    }

    // ── Admin application API (Google-authenticated Uncap team) ──────────
    if (url.pathname === '/api/admin/config' && request.method === 'GET') {
      return handleAdminConfig(env);
    }
    if (url.pathname === '/api/admin/google-login' && request.method === 'POST') {
      return handleGoogleLogin(request, env);
    }
    if (url.pathname === '/api/admin/me' && request.method === 'GET') {
      return handleAdminMe(request, env);
    }
    if (url.pathname === '/api/admin/logout' && request.method === 'POST') {
      return handleAdminLogout(request, env);
    }

    // Admin approval gate: every other /api/admin/* endpoint requires an
    // APPROVED @uncap.com user. Unapproved users can only check their status
    // (me), sign out, and read config. bp-token is exempt — it has its own
    // dual admin/portal auth and is called by signed-in portal customers.
    if (url.pathname.startsWith('/api/admin/') && url.pathname !== '/api/admin/bp-token') {
      const gate = await getAdminSession(request, env);
      if (!gate) return json(401, { ok: false, error: 'Not signed in' });
      if (!(await adminIsApproved(env, gate.email))) {
        return json(403, { ok: false, error: 'Your account is pending approval from denis@uncap.com.' });
      }
      if (!_finPurged) { _finPurged = true; if (ctx && ctx.waitUntil) ctx.waitUntil(Promise.all([purgeFinancialData(env), keepSignaturesV1(env), backfillCompanyMetaV1(env), backfillDraftMetaV1(env), resetFinncorpBlueprint(env).then(() => publishFinncorpBlueprint(env)).then(() => applyCompanyFixes(env)), applyContactFixes(env)]).catch(() => { _finPurged = false; })); }
    }

    if (url.pathname === '/api/admin/users' && request.method === 'GET') {
      return handleAdminListUsers(request, env);
    }
    if (url.pathname === '/api/admin/users/approve' && request.method === 'POST') {
      return handleAdminApproveUser(request, env);
    }
    if (url.pathname === '/api/admin/blueprints' && request.method === 'GET') {
      return handleAdminBlueprints(request, env);
    }
    if (url.pathname === '/api/admin/blueprints' && request.method === 'POST') {
      return handleAdminCreateBlueprint(request, env, ctx);
    }
    if (url.pathname === '/api/admin/blueprint/delete' && request.method === 'POST') {
      return handleAdminDeleteBlueprint(request, env);
    }
    if (url.pathname === '/api/admin/blueprint/content' && request.method === 'POST') {
      return handleAdminSaveBlueprintContent(request, env);
    }
    if (url.pathname === '/api/admin/blueprint/template' && request.method === 'POST') {
      return handleAdminBlueprintTemplate(request, env);
    }
    if (url.pathname === '/api/admin/blueprint/generate' && request.method === 'POST') {
      return handleAdminGenerateBlueprint(request, env);
    }
    if (url.pathname === '/api/admin/blueprint-meta' && request.method === 'POST') {
      return handleAdminBlueprintMeta(request, env);
    }
    if (url.pathname === '/api/admin/access-log' && request.method === 'GET') {
      return handleAdminAccessLog(request, env);
    }
    if (url.pathname === '/api/admin/bp-token' && request.method === 'POST') {
      return handleAdminBpToken(request, env, ctx);
    }
    if (url.pathname === '/api/admin/items' && request.method === 'GET') {
      return handleAdminListItems(request, env);
    }
    if (url.pathname === '/api/admin/items' && request.method === 'POST') {
      return handleAdminCreateItem(request, env);
    }
    if (url.pathname === '/api/admin/item/update' && request.method === 'POST') {
      return handleAdminUpdateItem(request, env);
    }
    if (url.pathname === '/api/admin/item/delete' && request.method === 'POST') {
      return handleAdminDeleteItem(request, env);
    }
    if (url.pathname === '/api/estimate/content' && request.method === 'GET') {
      return handleEstimateContent(request, env);
    }
    if (url.pathname === '/api/admin/estimate' && request.method === 'GET') {
      return handleAdminGetEstimate(request, env);
    }
    if (url.pathname === '/api/admin/estimate' && request.method === 'POST') {
      return handleAdminSaveEstimate(request, env);
    }
    if (url.pathname === '/api/admin/estimate/delete' && request.method === 'POST') {
      return handleAdminDeleteEstimate(request, env);
    }
    if (url.pathname === '/api/estimate/approve' && request.method === 'POST') {
      return handleEstimateApprove(request, env, ctx);
    }
    if (url.pathname === '/api/admin/pipeline' && request.method === 'GET') {
      // Cache the board (SWR, short fresh window) so it paints instantly and
      // self-heals; ?refresh=1 forces a live rebuild after a change.
      return swrCached(request, env, ctx, () => handleAdminPipeline(request, env), { freshMs: 15000 });
    }
    if (url.pathname === '/api/admin/discoveries' && request.method === 'GET') {
      return handleAdminListDiscoveries(request, env);
    }
    if (url.pathname === '/api/admin/activity' && request.method === 'GET') {
      // The feed is a 4-prefix list() + per-key gets (up to ~1200 reads);
      // a 30s SWR window keeps the dashboard snappy without going stale.
      return swrCached(request, env, ctx, () => handleAdminActivity(request, env), { freshMs: 30000 });
    }
    if (url.pathname === '/api/admin/discovery/submission' && request.method === 'GET') {
      return handleAdminDiscoverySubmission(request, env);
    }
    if (url.pathname === '/api/admin/discovery/delete' && request.method === 'POST') {
      return handleAdminDeleteDiscovery(request, env);
    }
    if (url.pathname === '/api/admin/discovery/transcribe-token' && request.method === 'POST') {
      return handleAdminDiscoveryTranscribeToken(request, env);
    }
    if (url.pathname === '/api/admin/discovery/transcript-fill' && request.method === 'POST') {
      return handleAdminDiscoveryTranscriptFill(request, env);
    }
    if (url.pathname === '/api/admin/discovery/transcript' && request.method === 'GET') {
      return handleAdminDiscoveryGetTranscript(request, env);
    }
    if (url.pathname === '/api/admin/discovery/prefill' && request.method === 'POST') {
      return handleAdminDiscoveryPrefill(request, env);
    }
    if (url.pathname === '/api/discovery/logo' && request.method === 'GET') {
      return cachedImage(request, ctx, () => handleDiscoveryLogo(request, env));
    }

    // ── Discovery experience (public /discovery/<handle>/) ───────────────
    if (url.pathname === '/api/discovery/meta' && request.method === 'GET') {
      return handleDiscoveryMeta(request, env);
    }
    if (url.pathname === '/api/discovery/request-code' && request.method === 'POST') {
      return handleDiscoveryRequestCode(request, env);
    }
    if (url.pathname === '/api/discovery/verify' && request.method === 'POST') {
      return handleDiscoveryVerify(request, env);
    }
    if (url.pathname === '/api/discovery/answers' && request.method === 'GET') {
      return handleDiscoveryGetAnswers(request, env);
    }
    if (url.pathname === '/api/discovery/answers' && request.method === 'POST') {
      return handleDiscoverySaveAnswers(request, env, ctx);
    }
    if (url.pathname === '/api/discovery/submit' && request.method === 'POST') {
      return handleDiscoverySubmit(request, env, ctx);
    }
    if (url.pathname === '/api/admin/discoveries' && request.method === 'POST') {
      return handleAdminCreateDiscovery(request, env, ctx);
    }
    if (url.pathname === '/api/admin/attio/companies' && request.method === 'GET') {
      return handleAdminAttioSearchCompanies(request, env, ctx);
    }
    if (url.pathname === '/api/admin/attio/people' && request.method === 'GET') {
      return handleAdminAttioSearchPeople(request, env, ctx);
    }
    if (url.pathname === '/api/admin/notifications' && request.method === 'GET') {
      return handleAdminNotifications(request, env);
    }
    if (url.pathname === '/api/admin/notifications/seen' && request.method === 'POST') {
      return handleAdminNotificationsSeen(request, env);
    }
    if (url.pathname === '/api/admin/incentives' && request.method === 'GET') {
      return handleAdminIncentives(request, env);
    }
    if (url.pathname === '/api/admin/incentives/contacts' && request.method === 'GET') {
      return handleAdminIncentiveContacts(request, env, ctx);
    }
    if (url.pathname === '/api/admin/incentives/leads' && request.method === 'GET') {
      return handleAdminIncentiveLeads(request, env, ctx);
    }
    if (url.pathname === '/api/admin/incentives/phone' && request.method === 'POST') {
      return handleAdminIncentivePhone(request, env, ctx);
    }
    if (url.pathname === '/api/admin/incentives/chat' && (request.method === 'GET' || request.method === 'POST')) {
      return request.method === 'GET' ? handleAdminIncentiveChat(request, env, ctx) : handleAdminIncentiveOpenChat(request, env, ctx);
    }
    if (url.pathname === '/api/admin/incentives/chat/delete' && request.method === 'POST') {
      return handleAdminIncentiveDeleteChat(request, env);
    }
    if (url.pathname === '/api/admin/incentives/message' && request.method === 'POST') {
      return handleAdminIncentiveMessage(request, env);
    }
    if (url.pathname === '/api/admin/slack-view-test' && request.method === 'GET') {
      return handleAdminSlackViewTest(request, env);
    }
    if (url.pathname === '/api/admin/incentives/tremendous' && request.method === 'GET') {
      return handleAdminTremendousHistory(request, env);
    }
    if (url.pathname === '/api/admin/incentives/tremendous/links' && request.method === 'POST') {
      return handleAdminTremendousLinks(request, env);
    }
    if (url.pathname === '/api/admin/incentives/setup' && request.method === 'GET') {
      return handleAdminIncentiveSetup(request, env);
    }
    if (url.pathname === '/api/admin/incentives/link' && request.method === 'POST') {
      return handleAdminIncentiveLink(request, env);
    }
    if (url.pathname === '/api/admin/incentives/cancel' && request.method === 'POST') {
      return handleAdminIncentiveCancel(request, env, ctx);
    }
    if (url.pathname === '/api/admin/incentives/remove' && request.method === 'POST') {
      return handleAdminRemoveIncentive(request, env);
    }
    if (url.pathname === '/api/admin/incentives/reward' && request.method === 'POST') {
      return handleAdminIncentiveReward(request, env, ctx);
    }
    if (url.pathname === '/api/admin/attio/company-people' && request.method === 'GET') {
      return handleAdminAttioCompanyPeople(request, env, ctx);
    }
    if (url.pathname === '/api/admin/blueprint-tos' && request.method === 'GET') {
      return handleAdminGetTos(request, env);
    }
    if (url.pathname === '/api/admin/blueprint-tos' && request.method === 'POST') {
      return handleAdminSaveTos(request, env);
    }
    // Public read so a blueprint page itself (sign modal, print modes) can
    // pull the current custom Terms of Service text — not sensitive, just
    // legal copy, so no session is required here.
    if (url.pathname === '/api/blueprint-tos' && request.method === 'GET') {
      return handlePublicTos(request, env);
    }
    // Manual override backing the admin dashboard's status dropdown, for
    // marking a blueprint signed when the client signed a physical/paper
    // copy instead of using the digital flow (or clearing that record).
    if (url.pathname === '/api/admin/companies' && request.method === 'GET') {
      return handleAdminListCompanies(request, env);
    }
    if (url.pathname === '/api/admin/companies' && request.method === 'POST') {
      return handleAdminCreateCompany(request, env);
    }
    if (url.pathname === '/api/admin/company' && request.method === 'GET') {
      return handleAdminGetCompany(request, env);
    }
    if (url.pathname === '/api/admin/company/activity' && request.method === 'GET') {
      // Scans the whole activity log to pick one company's rows; SWR-cache
      // per company (?id= is part of the cache key) for 30s.
      return swrCached(request, env, ctx, () => handleAdminCompanyActivity(request, env), { freshMs: 30000 });
    }
    if (url.pathname === '/api/admin/company/artifact-delete' && request.method === 'POST') {
      return handleAdminCompanyArtifactDelete(request, env);
    }
    if (url.pathname === '/api/admin/company/update' && request.method === 'POST') {
      return handleAdminUpdateCompany(request, env);
    }
    if (url.pathname === '/api/admin/company/delete' && request.method === 'POST') {
      return handleAdminDeleteCompany(request, env);
    }
    if (url.pathname === '/api/admin/company/decline' && request.method === 'POST') {
      return handleAdminCompanyDecline(request, env);
    }
    if (url.pathname === '/api/admin/company/invite' && request.method === 'POST') {
      return handleAdminCompanyInvite(request, env);
    }
    if (url.pathname === '/api/admin/company/file' && request.method === 'POST') {
      return handleAdminCompanyFileUpload(request, env);
    }
    if (url.pathname === '/api/admin/company/file-delete' && request.method === 'POST') {
      return handleAdminCompanyFileDelete(request, env);
    }
    if (url.pathname === '/api/admin/company/file' && request.method === 'GET') {
      return handleAdminCompanyFileGet(request, env);
    }
    if (url.pathname === '/api/company/logo' && request.method === 'GET') {
      return cachedImage(request, ctx, () => handleCompanyLogo(request, env));
    }
    if (url.pathname === '/api/blueprint/content' && request.method === 'GET') {
      return handleBlueprintContent(request, env);
    }
    if (url.pathname === '/api/portal/request-code' && request.method === 'POST') {
      return handlePortalRequestCode(request, env);
    }
    if (url.pathname === '/api/portal/verify' && request.method === 'POST') {
      return handlePortalVerify(request, env, ctx);
    }
    if (url.pathname === '/api/portal/me' && request.method === 'GET') {
      return handlePortalMe(request, env);
    }
    if (url.pathname === '/api/portal/file' && request.method === 'GET') {
      return handlePortalFile(request, env);
    }
    if (url.pathname === '/api/portal/logout' && request.method === 'POST') {
      return handlePortalLogout(request, env);
    }
    if (url.pathname === '/api/admin/mark-signed' && request.method === 'POST') {
      return handleAdminMarkSigned(request, env, ctx);
    }

    // /discovery/<handle>/ is the single discovery experience app, served
    // for any handle. The app reads the handle from location.pathname and
    // loads its data over /api/discovery/*. Handles are dot-free slugs, so
    // real assets under /discovery/ (index.html, *.jsx, *.js — all with a
    // dot) never match here and are served normally by Static Assets.
    // Clean URLs for the static legal pages: /legal/privacy and /legal/terms
    // map to their .html assets (html_handling is off, so we route explicitly).
    const legalMatch = url.pathname.match(/^\/legal\/(privacy|terms)\/?$/);
    if (legalMatch && (request.method === 'GET' || request.method === 'HEAD')) {
      const assetUrl = new URL(url.toString());
      assetUrl.pathname = `/legal/${legalMatch[1]}.html`;
      return withSecurityHeaders(await env.ASSETS.fetch(new Request(assetUrl.toString(), request)), url);
    }

    // The admin dashboard lives at /admin (client-side routes /admin/
    // discoveries|blueprints|companies and the company profile page
    // /admin/company/<id> included); the root is the portal.
    if (/^\/admin(\/(sales(\/(process|items|template))?|pipeline|products|discoveries|blueprints|companies|users|settings(\/(users|template))?|company\/[a-z0-9-]+|estimate\/[a-z0-9-]+|blueprint\/[a-z0-9-]+))?\/?$/.test(url.pathname) && (request.method === 'GET' || request.method === 'HEAD')) {
      const assetUrl = new URL(url.toString());
      assetUrl.pathname = '/admin/index.html';
      return withSecurityHeaders(await env.ASSETS.fetch(new Request(assetUrl.toString(), request)), url);
    }

    // ── Per-company portal folders ───────────────────────────────────────
    // Every company lives at /<companyId>/ (id = its store domain label):
    //   /<id>/company   → portal shell (profile, team, documents)
    //   /<id>/discovery → the discovery experience (or portal fallback)
    //   /<id>/blueprint → the blueprint proposal (or portal fallback)
    //   /<id>/delivery, /<id>/growth → portal shell placeholders
    // Future portal functions keep extending this folder structure.
    if (request.method === 'GET' || request.method === 'HEAD') {
      // Embedded experience documents: the portal shell keeps its toolbar
      // and loads the real discovery / blueprint page in a frame from
      // /<id>/<tab>/app. Relative blueprint assets resolve against
      // /<id>/blueprint/ and are mapped below.
      const coApp = url.pathname.match(/^\/([a-z0-9-]{2,60})\/(discovery|blueprint|estimate)\/app(\/?)$/);
      if (coApp && !PORTAL_RESERVED.has(coApp[1])) {
        if (coApp[3]) return Response.redirect(`${url.origin}/${coApp[1]}/${coApp[2]}/app`, 301);
        const co = await getCompany(env, coApp[1]);
        if (co) {
          if (coApp[2] === 'estimate') {
            const est = await getEstimate(env, co.id);
            const admin = await getAdminSession(request, env);
            if ((est && est.status === 'ready') || (admin && await adminIsApproved(env, admin.email))) {
              const assetUrl = new URL(url.toString());
              assetUrl.pathname = '/estimate-template/index.html';
              return withSecurityHeaders(await env.ASSETS.fetch(new Request(assetUrl.toString(), request)), url);
            }
          }
          if (coApp[2] === 'discovery' && co.discoveryHandle) {
            const assetUrl = new URL(url.toString());
            assetUrl.pathname = '/discovery/index.html';
            return withSecurityHeaders(await env.ASSETS.fetch(new Request(assetUrl.toString(), request)), url);
          }
          if (coApp[2] === 'blueprint') {
            // Bespoke shipped page wins; else the dynamic templated page when
            // the draft's content is ready. The registry matches by the
            // company's blueprintId first, then by the company folder id
            // itself, so a shipped page whose registry id is the company id
            // serves even when the draft got a different name-derived slug.
            const entry = BLUEPRINT_REGISTRY.find((b) => b.id === co.blueprintId)
              || BLUEPRINT_REGISTRY.find((b) => b.id === co.id);
            if (entry) {
              // A disabled blueprint stays reachable for the team only.
              const meta = await getBpMeta(env, entry.id);
              if (meta.disabled && !(await getApprovedAdmin(request, env))) {
                return disabledBlueprintPage();
              }
              const assetUrl = new URL(url.toString());
              assetUrl.pathname = `/${entry.dir}/index.html`;
              return withSecurityHeaders(await env.ASSETS.fetch(new Request(assetUrl.toString(), request)), url);
            }
            const tplDraft = co.blueprintId ? await blueprintDraft(env, co.blueprintId) : null;
            const tpl = templateEntry(tplDraft);
            if (tpl) {
              const admin = await getApprovedAdmin(request, env);
              const meta = await getBpMeta(env, tpl.id);
              if (admin || (tplDraft.ready && !meta.disabled)) {
                const assetUrl = new URL(url.toString());
                assetUrl.pathname = `/${tpl.dir}/index.html`;
                return withSecurityHeaders(await env.ASSETS.fetch(new Request(assetUrl.toString(), request)), url);
              }
              if (meta.disabled) return disabledBlueprintPage();
            }
            if (!tpl && co.blueprintId && await blueprintIsViewable(env, co.blueprintId)) {
              const assetUrl = new URL(url.toString());
              assetUrl.pathname = '/blueprint-template/index.html';
              return withSecurityHeaders(await env.ASSETS.fetch(new Request(assetUrl.toString(), request)), url);
            }
          }
        }
      }
      // Tab pages always render the portal shell — the toolbar never
      // disappears; the shell embeds the experience below it.
      const coMatch = url.pathname.match(/^\/([a-z0-9-]{2,60})(?:\/(company|estimate|discovery|blueprint|onboarding|delivery|growth))?\/?$/);
      if (coMatch && !PORTAL_RESERVED.has(coMatch[1])) {
        const co = await getCompany(env, coMatch[1]);
        if (co) {
          if (!coMatch[2]) return Response.redirect(`${url.origin}/${co.id}/company`, 302);
          const assetUrl = new URL(url.toString());
          assetUrl.pathname = '/index.html';
          return withSecurityHeaders(await env.ASSETS.fetch(new Request(assetUrl.toString(), request)), url);
        }
      }
      // Blueprint sub-assets under the company folder: /<id>/blueprint/<rest>
      const coBpSub = url.pathname.match(/^\/([a-z0-9-]{2,60})\/blueprint\/(.+)$/);
      if (coBpSub && !PORTAL_RESERVED.has(coBpSub[1]) && coBpSub[2] !== 'app') {
        const co = await getCompany(env, coBpSub[1]);
        // Same two-step registry match as the tab route above.
        const entry = co ? (BLUEPRINT_REGISTRY.find((b) => b.id === co.blueprintId)
          || BLUEPRINT_REGISTRY.find((b) => b.id === co.id)
          || (co.blueprintId ? await templateEntryFor(env, co.blueprintId) : null)) : null;
        if (entry) {
          // Proposal component bundles require a signed-in viewer; the page
          // shell, styles, and images stay public for the gate UI.
          if (isBlueprintContentPath(coBpSub[2])) {
            if (!(await canViewBlueprintContent(request, env, entry))) return blueprintContentDenied();
            const assetUrl = new URL(url.toString());
            assetUrl.pathname = `/${entry.dir}/${coBpSub[2]}`;
            const resp = withSecurityHeaders(await env.ASSETS.fetch(new Request(assetUrl.toString(), request)), url);
            resp.headers.set('cache-control', 'private, no-store');
            return resp;
          }
          const assetUrl = new URL(url.toString());
          assetUrl.pathname = `/${entry.dir}/${coBpSub[2]}`;
          return withSecurityHeaders(assetCaching(await env.ASSETS.fetch(new Request(assetUrl.toString(), request)), assetUrl), url);
        }
      }
    }

    if (/^\/BlueprintTemplate\/(v\d+|clients\/[^/]+)\/components\//i.test(safeDecodePath(url.pathname)) && !(await getApprovedAdmin(request, env))) {
      return blueprintContentDenied();
    }

    const discMatch = url.pathname.match(/^\/discovery\/([a-z0-9-]+)\/?$/);
    if (discMatch && (request.method === 'GET' || request.method === 'HEAD')) {
      // Old-style discovery URL: send it to the company folder when one
      // owns this discovery, so every client lands on the new experience.
      // Admins previewing from the dashboard get the raw page (no redirect)
      // so it can render framed inside the admin shell.
      const owner = await findCompanyByDiscoveryHandle(env, discMatch[1]);
      if (owner && !(await getApprovedAdmin(request, env))) {
        return Response.redirect(`${url.origin}/${owner.id}/discovery`, 301);
      }
      const assetUrl = new URL(url.toString());
      assetUrl.pathname = '/discovery/index.html';
      return withSecurityHeaders(await env.ASSETS.fetch(new Request(assetUrl.toString(), request)), url);
    }

    // /blueprint/<id>/<rest> is a transparent alias for the blueprint's
    // actual static files at /<dir>/<rest> — no files moved, this Worker
    // just rewrites the request before handing it to Static Assets. Every
    // sub-resource (CSS/JS/images) the page requests relatively also
    // passes back through this same fetch handler, so the whole page
    // resolves correctly under its new URL without touching any of the
    // per-blueprint HTML/JS.
    const bpMatch = url.pathname.match(/^\/blueprint\/([a-z0-9-]+)(\/.*)?$/);
    if (bpMatch) {
      let entry = BLUEPRINT_REGISTRY.find((b) => b.id === bpMatch[1]);
      if (!entry && bpMatch[1] === TEMPLATE_PREVIEW_ID) {
        if (!(await getApprovedAdmin(request, env))) return blueprintContentDenied();
        entry = templatePreviewEntry();
      }
      if (!entry) entry = templateEntry(await blueprintDraft(env, bpMatch[1]));
      if (entry) {
        // Disabled blueprints: block the page document itself for anyone
        // without an admin session. Only the index path, so regular
        // sub-asset traffic (CSS/JS/images) never pays the KV lookup.
        const rest = bpMatch[2] || '/';
        if (request.method === 'GET' && (rest === '/' || rest === '/index.html')) {
          // Old-style blueprint URL: redirect the document to its company
          // folder; sub-assets keep serving from here untouched. Approved
          // admins previewing from the dashboard get the raw page (no
          // redirect) so it can render framed inside the admin shell.
          const owner = await findCompanyByBlueprintId(env, entry.id);
          if (owner && !(await getApprovedAdmin(request, env))) {
            return Response.redirect(`${url.origin}/${owner.id}/blueprint/`, 301);
          }
          // Template pages only open here for the team; clients always come
          // through their company folder, which applies the ready gate.
          if (entry.template && !(await getApprovedAdmin(request, env))) return blueprintContentDenied();
          const meta = await getBpMeta(env, entry.id);
          if (meta.disabled && !(await getApprovedAdmin(request, env))) {
            return disabledBlueprintPage();
          }
        }
        // Proposal component bundles require a signed-in viewer (approved
        // admin, or the portal of the company that owns this blueprint).
        // The page shell, styles, and images stay public for the gate UI.
        if (isBlueprintContentPath(rest)) {
          if (!(await canViewBlueprintContent(request, env, entry))) return blueprintContentDenied();
          const assetUrl = new URL(url.toString());
          assetUrl.pathname = `/${entry.dir}${rest}`;
          const resp = withSecurityHeaders(await env.ASSETS.fetch(new Request(assetUrl.toString(), request)), url);
          resp.headers.set('cache-control', 'private, no-store');
          return resp;
        }
        // Resolve the directory-index case ourselves rather than relying
        // on Static Assets' automatic index.html-for-trailing-slash
        // behavior, which may not apply the same way to a synthetically
        // constructed Request as it does to the original incoming one.
        const assetPath = rest === '/' ? '/index.html' : rest;
        const assetUrl = new URL(url.toString());
        assetUrl.pathname = `/${entry.dir}${assetPath}`;
        return withSecurityHeaders(await env.ASSETS.fetch(new Request(assetUrl.toString(), request)), url);
      }
      // Not in the registry: an admin previewing a templated draft gets the
      // dynamic page here (even before it's marked ready), so the editor's
      // Preview shows work-in-progress. Non-admins never reach a draft this
      // way — its real URL is the company folder, gated by the portal.
      const rest = bpMatch[2] || '/';
      if (request.method === 'GET' && (rest === '/' || rest === '/index.html')) {
        const draft = await blueprintDraft(env, bpMatch[1]);
        if (draft && draft.content && await getApprovedAdmin(request, env)) {
          const assetUrl = new URL(url.toString());
          assetUrl.pathname = '/blueprint-template/index.html';
          return withSecurityHeaders(await env.ASSETS.fetch(new Request(assetUrl.toString(), request)), url);
        }
      }
      // Unknown slug under /blueprint/ — fall through to the normal
      // static-asset/SPA-fallback handling below (same as any other 404).
    }

    return withSecurityHeaders(assetCaching(await env.ASSETS.fetch(request), url), url);
  },
};

// With run_worker_first, Cloudflare doesn't apply public/_headers to what the
// Worker returns, so the cache policy lives here too: byte-stable files
// (vendor, fonts, asset folders, ?v=<deploy hash> code) cache for a year,
// HTML always revalidates so a deploy shows at once. A stamp that never got
// replaced (literal DEPLOY_HASH) is not trusted.
const IMMUTABLE = 'public, max-age=31536000, immutable';
function assetCaching(resp, url) {
  if (resp.status !== 200) return resp;
  const p = url.pathname;
  const v = url.searchParams.get('v');
  const type = resp.headers.get('content-type') || '';
  let cc = '';
  if (/^\/(vendor|fonts|assets)\//.test(p) || p === '/favicon-32.png'
    || /^\/[^/]+\/assets\//.test(p) && !p.startsWith('/BlueprintTemplate/')
    || (v && v !== 'DEPLOY_HASH' && /\.(js|css)$/.test(p))) cc = IMMUTABLE;
  // Shared Template images are sometimes replaced in place: a day, refreshed
  // in the background after that.
  else if (p.startsWith('/BlueprintTemplate/assets/')) cc = 'public, max-age=86400, stale-while-revalidate=604800';
  else if (type.startsWith('text/html')) cc = 'public, max-age=0, must-revalidate';
  if (!cc) return resp;
  const r = new Response(resp.body, resp);
  r.headers.set('cache-control', cc);
  return r;
}

function disabledBlueprintPage() {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<meta name="robots" content="noindex,nofollow"/><title>Uncap Blueprint</title>
<style>html,body{margin:0;height:100%;background:#F2EFE7;-webkit-font-smoothing:antialiased}
body{display:flex;align-items:center;justify-content:center;font-family:Inter,-apple-system,sans-serif;color:#0A0A0A}
.card{max-width:420px;padding:40px 32px;text-align:center}
.eyebrow{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;color:#8A8780;margin-bottom:14px}
h1{font-size:24px;letter-spacing:-.02em;margin:0 0 10px}p{font-size:14.5px;line-height:1.55;color:#4A4A4A;margin:0}</style>
</head><body><div class="card"><div class="eyebrow">Uncap Blueprint</div>
<h1>This proposal is no longer available.</h1>
<p>The link has been deactivated. If you believe this is a mistake, contact your Uncap lead or email hey@uncap.com.</p>
</div></body></html>`;
  return withSecurityHeaders(new Response(html, { status: 403, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } }));
}

// ----------------------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------------------
// Security response headers applied to every worker response (API JSON,
// static assets, blueprint pages). The CSP is deliberately compatible with
// the no-build/in-browser-Babel architecture — @babel/standalone needs
// 'unsafe-eval' and the inline `text/babel` scripts need 'unsafe-inline' —
// but it still locks the exfiltration-relevant directives: connect-src is
// same-origin only (a stolen bearer token can't be POSTed to an attacker
// host), frame-ancestors 'self' allows only our own portal shell to frame
// pages (the discovery/blueprint embeds) while still blocking clickjacking
// from other origins, and script/style/font
// origins are pinned to the three known externals (Google Sign-In, Google
// Fonts, and unpkg for the two SRI-pinned print/demo pages).
// 'unsafe-eval' is only needed where the page transpiles JSX in the browser
// with @babel/standalone — i.e. local `wrangler dev`. Production ships
// precompiled plain .js (the deploy step drops Babel), so the live CSP omits
// it. unpkg.com is not referenced anywhere and is dropped from both.
function cspFor(url) {
  const isProd = !url || url.hostname === GO_HOST;
  const scriptSrc = isProd
    ? "script-src 'self' 'unsafe-inline' https://accounts.google.com"
    : "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://accounts.google.com";
  return [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    "media-src 'self' data: https:",
    // wss://api.deepgram.com: the discovery live-transcription stream (admin
    // mints a short-lived key server-side; audio goes browser → Deepgram).
    "connect-src 'self' https://accounts.google.com wss://api.deepgram.com",
    "frame-src 'self' https://accounts.google.com",
    "frame-ancestors 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; ');
}

const SECURITY_HEADERS = {
  'X-Frame-Options': 'SAMEORIGIN',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
  // microphone=(self): discovery live transcription mixes the rep's mic into
  // the captured call audio; everything else stays denied.
  'Permissions-Policy': 'geolocation=(), camera=(), microphone=(self), payment=(), display-capture=(), usb=(), serial=()',
  // Isolate the browsing context from any popup it opens (and vice versa),
  // while staying compatible with the Google Sign-In popup.
  'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
};

// Reattach headers on a (possibly immutable) response by rebuilding it.
function withSecurityHeaders(resp, url) {
  const headers = new Headers(resp.headers);
  for (const k in SECURITY_HEADERS) headers.set(k, SECURITY_HEADERS[k]);
  headers.set('Content-Security-Policy', cspFor(url));
  return new Response(resp.body, { status: resp.status, statusText: resp.statusText, headers });
}

const json = (status, body) =>
  withSecurityHeaders(new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  }));

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

// Strip CR/LF so a user-supplied value can't inject additional email
// headers when interpolated into the raw MIME header block.
const stripHeaderValue = (s) => String(s == null ? '' : s).replace(/[\r\n]+/g, ' ').trim();

const clientIp = (request) => request.headers.get('CF-Connecting-IP') || '';
const clientUa = (request) => request.headers.get('User-Agent') || '';

// Coarse, eventually-consistent fixed-window rate limiter backed by KV.
// Not a precise quota — it exists to blunt brute-force and email-bombing.
// Returns true if the caller is under the limit (and counts this hit),
// false if the window is exhausted.
async function rateLimit(env, key, max, windowSec, { strict = false } = {}) {
  const bucket = Math.floor(Date.now() / 1000 / windowSec);
  const k = `rl:${key}:${bucket}`;
  let n = 0;
  // strict: a KV error counts as over-limit (used on code verification,
  // where silently skipping the counter would be worse than a retry).
  try { n = parseInt(await env.BLUEPRINT_AUTH.get(k), 10) || 0; } catch { if (strict) return false; n = 0; }
  if (n >= max) return false;
  await env.BLUEPRINT_AUTH.put(k, String(n + 1), { expirationTtl: windowSec + 60 }).catch(() => {});
  return true;
}

// In-isolate fixed-window counter. KV counters are eventually consistent, so
// a concurrent burst can read stale counts; this map is atomic within the
// isolate and stops single-source bursts cold. It complements, never
// replaces, the KV counters.
const _memHits = new Map();
function memoryLimit(key, max, windowSec) {
  const now = Date.now();
  if (_memHits.size > 5000) _memHits.clear();
  const e = _memHits.get(key);
  if (!e || e.reset <= now) { _memHits.set(key, { n: 1, reset: now + windowSec * 1000 }); return true; }
  e.n += 1;
  return e.n <= max;
}

// Constant-time string comparison for short secrets (codes).
function timingSafeEqual(a, b) {
  const x = String(a || ''), y = String(b || '');
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

// Fetch + parse a blueprint bearer session, tolerating a corrupt record.
// Discovery sessions share the `session:` prefix but carry `kind`; they are
// not valid on blueprint endpoints, and a blueprint session always names
// its blueprint.
async function getBlueprintSession(env, token) {
  if (!/^[a-f0-9]{48}$/.test(String(token || ''))) return null;
  const raw = await env.BLUEPRINT_AUTH.get(`session:${token}`);
  if (!raw) return null;
  try {
    const s = JSON.parse(raw);
    if (!s || s.kind || !s.blueprintId) return null;
    return s;
  } catch { return null; }
}

// Admin session that is also still approved (Pending/revoked accounts hold a
// cookie so /api/admin/me can show their status, but they must not pass any
// content or token gate).
async function getApprovedAdmin(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return null;
  return (await adminIsApproved(env, sess.email)) ? sess : null;
}

// Portal session re-validated against the company's current state: the
// company must still exist, not be declined, and the session email must
// still be one of its contacts. Returns { sess, co } or null.
async function getFreshPortalSession(request, env) {
  const sess = await getPortalSession(request, env);
  if (!sess || !sess.companyId) return null;
  const co = await getCompany(env, sess.companyId);
  if (!co || co.declined) return null;
  if (!companyEmails(co).includes(sess.email)) return null;
  return { sess, co };
}

// Shipped (bespoke) blueprint pages are static files, but their component
// bundles carry the proposal itself. Serving those requires an approved
// admin or a portal session whose company owns the blueprint; the page
// shell, styles, and images stay public so the sign-in gate can render.
async function canViewBlueprintContent(request, env, entry) {
  if (await getApprovedAdmin(request, env)) return true;
  const fresh = await getFreshPortalSession(request, env);
  if (!fresh) return false;
  return fresh.co.blueprintId === entry.id || fresh.co.id === entry.id;
}

// Paths under a blueprint dir that carry proposal content (vs the public
// page shell/assets). Decoded and slash-collapsed so an encoded or doubled
// separator can't slip past the prefix check (dot segments are already
// normalized by `new URL`).
function safeDecodePath(p) {
  let out = String(p || '');
  try { out = decodeURIComponent(out); } catch { /* keep raw */ }
  return out.replace(/\/+/g, '/');
}

function isBlueprintContentPath(rest) {
  let p = String(rest || '');
  try { p = decodeURIComponent(p); } catch { /* keep raw */ }
  p = ('/' + p).replace(/\/+/g, '/');
  return p.startsWith('/components/');
}

function blueprintContentDenied() {
  const resp = withSecurityHeaders(new Response('Sign in to view this blueprint.', {
    status: 401,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'private, no-store' },
  }));
  return resp;
}

// Blueprint bearer sessions are bound to the IP + User-Agent they were
// minted for, so a token exfiltrated via page XSS can't be replayed from
// elsewhere. Only enforced when the session actually carries the bound
// values, so pre-existing sessions aren't force-logged-out on rollout.
function sessionBindingOk(sess, request) {
  if (!sess) return false;
  if (sess.ip && sess.ip !== clientIp(request)) return false;
  if (sess.userAgent && sess.userAgent !== clientUa(request)) return false;
  return true;
}

function genCode() {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(buf[0] % 1_000_000).padStart(6, '0');
}

function genToken() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function normalizeBlueprintId(raw) {
  return (raw || 'unknown').toString().trim().toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'unknown';
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// A Client Lead or Associated Contact picked from Attio. attioId is kept
// for reference/back-linking; email is what actually matters for access.
function sanitizeContact(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const email = (raw.email || '').toString().trim().toLowerCase();
  if (!email || !EMAIL_RE.test(email)) return null;
  return {
    attioId: (raw.attioId || '').toString().trim().slice(0, 100),
    name: (raw.name || '').toString().trim().slice(0, 200),
    title: (raw.title || '').toString().trim().slice(0, 120),
    email,
  };
}

function sanitizeContacts(raw, max) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const item of raw) {
    const c = sanitizeContact(item);
    if (c && !out.some((existing) => existing.email === c.email)) out.push(c);
    if (out.length >= (max || 20)) break;
  }
  return out;
}

// ----------------------------------------------------------------------------
// Handlers
// ----------------------------------------------------------------------------
function genRandSlug() {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

// Lightweight session lookup — the admin toolbar polls this on mount to
// decide whether to render itself, and to know what to call /admin
// endpoints with. Returns the session record minus internal fields.
async function handleSession(request, env) {
  let body;
  try { body = await request.json(); }
  catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  const token = (body.token || '').toString().trim();
  if (!token) return json(400, { ok: false, error: 'Missing token' });

  const sess = await getBlueprintSession(env, token);
  if (!sess) return json(401, { ok: false, error: 'Session expired' });
  if (!sessionBindingOk(sess, request)) return json(401, { ok: false, error: 'Session expired' });
  return json(200, {
    ok: true,
    email:       sess.email || '',
    admin:       !!sess.admin,
    selfTest:    !!sess.selfTest,
    blueprintId: sess.blueprintId || '',
  });
}

// Returns the access log for a given blueprintId — verification events
// and signature events sorted newest-first. Only callable by admin or
// self-test sessions (the @uncap.com team override). Anyone else
// gets a 403.
async function handleAccessLog(request, env) {
  let body;
  try { body = await request.json(); }
  catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  const token       = (body.token || '').toString().trim();
  const blueprintId = normalizeBlueprintId(body.blueprintId);
  if (!token) return json(400, { ok: false, error: 'Missing token' });

  const sess = await getBlueprintSession(env, token);
  if (!sess) return json(401, { ok: false, error: 'Session expired' });
  if (!sessionBindingOk(sess, request)) return json(401, { ok: false, error: 'Session expired' });
  if (!sess.admin && !sess.selfTest) return json(403, { ok: false, error: 'Not authorised' });
  // The token only unlocks the blueprint it was minted for, and the minting
  // admin must still be approved (tokens outlive revocation by up to 2h).
  if (sess.blueprintId !== blueprintId) return json(403, { ok: false, error: 'Not authorised' });
  if (!sess.email || !(await adminIsApproved(env, sess.email))) return json(403, { ok: false, error: 'Not authorised' });

  const events = await listBlueprintEvents(env, blueprintId);
  return json(200, { ok: true, blueprintId, events });
}

// Lets a signer fetch their own signature record so they can download a
// signed copy without any admin privilege — the signature record is keyed
// by the exact session token that signed it (signature:<blueprintId>:<token>),
// so this can only ever return the caller's own signature, never anyone
// else's.
async function handleMySignature(request, env) {
  let body;
  try { body = await request.json(); }
  catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  const token = (body.token || '').toString().trim();
  if (!token) return json(400, { ok: false, error: 'Missing token' });

  const sess = await getBlueprintSession(env, token);
  if (!sess) return json(401, { ok: false, error: 'Session expired' });
  if (!sessionBindingOk(sess, request)) return json(401, { ok: false, error: 'Session expired' });

  const sigRaw = await env.BLUEPRINT_AUTH.get(`signature:${sess.blueprintId}:${token}`);
  if (!sigRaw) return json(200, { ok: true, signature: null });
  try {
    return json(200, { ok: true, signature: JSON.parse(sigRaw) });
  } catch {
    return json(200, { ok: true, signature: null });
  }
}

// List up to 200 events of each type for a blueprint — verification
// events and signature events merged, newest-first. KV keys for access
// events are prefixed with the inverted timestamp so a plain prefix scan
// returns them already sorted; signature events don't carry the inverted
// prefix (the existing key shape stays stable for audit), so we sort
// in-memory.
async function listBlueprintEvents(env, blueprintId) {
  const [accessList, signList] = await Promise.all([
    env.BLUEPRINT_AUTH.list({ prefix: `access:${blueprintId}:`, limit: 200 }),
    env.BLUEPRINT_AUTH.list({ prefix: `signature:${blueprintId}:`, limit: 200 }),
  ]);

  const accessEvents = await Promise.all(
    accessList.keys.map((k) => env.BLUEPRINT_AUTH.get(k.name).then((v) => {
      if (!v) return null;
      try {
        const rec = JSON.parse(v);
        // Uncap team logins aren't tracked anymore; hide the ones
        // recorded before that change too.
        if (rec.selfTest || (rec.email || '').endsWith('@uncap.com')) return null;
        return { type: 'view', ...rec };
      } catch { return null; }
    }))
  );
  const signEvents = await Promise.all(
    signList.keys.map((k) => env.BLUEPRINT_AUTH.get(k.name).then((v) => {
      if (!v) return null;
      try { return { type: 'sign', ...JSON.parse(v) }; } catch { return null; }
    }))
  );

  return [...accessEvents.filter(Boolean), ...signEvents.filter(Boolean)]
    .sort((a, b) => {
      const ta = new Date(a.verifiedAt || a.signedAt || 0).getTime();
      const tb = new Date(b.verifiedAt || b.signedAt || 0).getTime();
      return tb - ta;
    });
}

// ── Cross-entity activity feed ───────────────────────────────────────────
// Append-only lifecycle log backing the dashboard home page: one record per
// create / edit / status-change / sign across both blueprints and
// discoveries. The key carries an inverted timestamp so a plain prefix scan
// returns newest-first (same trick as access:/discovery:). Best-effort — a
// failed write must never block the action that triggered it.
async function logActivity(env, ctx, ev, request) {
  const ts = Date.now();
  const key = `activity:${(9_999_999_999_999 - ts).toString(36).padStart(10, '0')}:${genRandSlug()}`;
  const rec = {
    ts:     new Date(ts).toISOString(),
    type:   (ev.type   || '').toString().slice(0, 20),   // created | edited | signed | status
    entity: (ev.entity || '').toString().slice(0, 20),   // blueprint | discovery
    id:     (ev.id     || '').toString().slice(0, 120),
    name:   (ev.name   || '').toString().slice(0, 200),
    actor:  (ev.actor  || '').toString().slice(0, 200),
    detail: (ev.detail || '').toString().slice(0, 300),
  };
  if (ev.ref) rec.ref = ev.ref.toString().slice(0, 120);
  const cf = (request && request.cf) || null;
  if (cf && cf.city) { rec.city = cf.city.toString().slice(0, 60); rec.region = (cf.regionCode || cf.region || '').toString().slice(0, 40); }
  // The event also rides in the key's metadata (trimmed to KV's 1024-byte cap)
  // so feeds read it from list() alone instead of one get per row.
  const meta = { ...rec };
  const bytes = () => new TextEncoder().encode(JSON.stringify(meta)).length;
  for (const f of ['detail', 'name', 'actor', 'id']) {
    if (bytes() <= 1000) break;
    meta[f] = meta[f].slice(0, Math.max(20, meta[f].length - (bytes() - 1000)));
  }
  const write = env.BLUEPRINT_AUTH.put(key, JSON.stringify(rec), { expirationTtl: ACCESS_LOG_TTL_SECONDS, ...(bytes() <= 1000 ? { metadata: meta } : {}) }).catch(() => {});
  if (ctx && ctx.waitUntil) ctx.waitUntil(write); else await write;
}

// Activity rows, newest first: from list metadata where written (every row
// since metadata shipped), a get only for older rows, capped so a long log
// can never push a request past Workers' 1000-operation limit.
async function readActivity(env, limit, maxGets = 300) {
  const list = await env.BLUEPRINT_AUTH.list({ prefix: 'activity:', limit });
  let gets = 0;
  const rows = await Promise.all(list.keys.map((k) => {
    if (k.metadata && k.metadata.ts) return k.metadata;
    if (gets++ >= maxGets) return null;
    return env.BLUEPRINT_AUTH.get(k.name, 'json').catch(() => null);
  }));
  return rows.filter(Boolean);
}

// Best-effort human-readable name for a blueprint id: shipped registry name,
// else the draft record's name, else the id itself.
async function bpDisplayName(env, id) {
  const reg = BLUEPRINT_REGISTRY.find((b) => b.id === id);
  if (reg) return reg.name;
  const raw = await env.BLUEPRINT_AUTH.get(`bp:${id}`);
  if (raw) { try { return JSON.parse(raw).name || id; } catch {} }
  return id;
}

// Whether a signer's "<package> · $<total>" matches the blueprint page's own
// BP_BUILDS / BP_CONNECTS price tables (read from its source, memoized per
// folder since assets only change on deploy). Pages total differently (build
// + connect, build only, build + a fixed setup), so any of those sums counts.
// False when nothing matches or the page can't be read.
const _pkgMemo = new Map();
async function packageMatchesPage(env, bpId, selection) {
  try {
    const page = BLUEPRINT_REGISTRY.find((b) => b.id === bpId) || templateEntry(await blueprintDraft(env, bpId));
    if (!page) return false;
    if (!_pkgMemo.has(page.dir)) {
      const resp = await env.ASSETS.fetch(new Request(`https://${GO_HOST}/${page.dir}/components/blueprint/BlueprintSections.jsx`));
      const src = resp.ok ? await resp.text() : '';
      const rows = (name) => [...(((src.match(new RegExp(`const ${name} = \\[([\\s\\S]*?)\\n\\];`)) || [])[1]) || '')
        .matchAll(/name: '([^']+)'[^\n]*?price: (\d+)/g)].map((m) => ({ name: m[1], price: Number(m[2]) }));
      // Fixed-scope pages (BP_LINES) total the sum of their line prices.
      const lines = ((src.match(/const BP_LINES = \[([\s\S]*?)\n\];/) || [])[1]) || '';
      _pkgMemo.set(page.dir, {
        builds: rows('BP_BUILDS'), connects: rows('BP_CONNECTS'),
        setup: Number((src.match(/BP_INTEGRATION_SETUP\s*=\s*(\d+)/) || [])[1] || 0),
        fixed: [...lines.matchAll(/price: (\d+)/g)].reduce((a, m) => a + Number(m[1]), 0),
      });
    }
    const { builds, connects, setup, fixed } = _pkgMemo.get(page.dir);
    const total = Number(((selection.match(/\$([\d,]+)\s*$/) || [])[1] || '').replace(/,/g, ''));
    if (fixed) return total === fixed;
    const summary = selection.replace(/\s*·\s*\$[\d,]+\s*$/, '');
    const build = builds.find((b) => summary.startsWith(b.name + ' Build'));
    if (!build || !total) return false;
    const connect = connects.find((c) => summary.includes(c.name));
    return [build.price, build.price + setup, connect ? build.price + connect.price : -1].includes(total);
  } catch { return false; }
}

// Records an Approve & kickoff signature. Writes a permanent KV record
// (kept for good: it is the legal audit trail) under signature:<blueprintId>:<token> and sends a richer
// notification email to denis@uncap.com that includes the signer's name,
// title, email, timestamp, IP, and user-agent.
//
// Skip rules:
//   - admin sessions   → no KV write, no email (we don't want admin
//                        previews polluting the audit log either).
//   - self-test session → KV record IS written, no email. Lets denis
//                        rehearse the full flow and verify the record
//                        without inbox spam.
async function handleSign(request, env, ctx) {
  let body;
  try { body = await request.json(); }
  catch { return json(400, { ok: false, error: 'Invalid JSON' }); }

  const token = (body.token || '').toString().trim();
  // Strip CR/LF: name flows into the notification email's Subject line.
  const name  = stripHeaderValue((body.name || '').toString()).slice(0, 200);
  const title = stripHeaderValue((body.title || '').toString()).slice(0, 200);
  // The package picked on pages with package selectors (optional).
  const selection = stripHeaderValue((body.selection || '').toString()).slice(0, 200);
  if (!token)        return json(400, { ok: false, error: 'Missing token' });
  if (!name || !title) return json(400, { ok: false, error: 'Both fields required' });

  const sess = await getBlueprintSession(env, token);
  if (!sess) return json(401, { ok: false, error: 'Session expired' });
  if (!sessionBindingOk(sess, request)) return json(401, { ok: false, error: 'Session expired' });

  if (sess.admin) return json(200, { ok: true, skipped: 'admin' });

  // A disabled or non-viewable blueprint can't be signed.
  const meta = await getBpMeta(env, sess.blueprintId);
  if (meta && meta.disabled) return json(403, { ok: false, error: 'This blueprint is no longer available.' });
  // Prices and terms hold until the proposal's expiry date.
  if (meta && isBpExpired(meta)) return json(403, { ok: false, error: 'This proposal has expired. Contact your Uncap lead for an updated one.' });

  // Idempotent: a token that already signed just returns ok, without a
  // second KV write, activity row, or notification email (anti-spam).
  const existingSig = await env.BLUEPRINT_AUTH.get(`signature:${sess.blueprintId}:${token}`);
  if (existingSig) return json(200, { ok: true, already: true });

  // One signing attempt burst per session token.
  if (!memoryLimit(`sign:${token}`, 5, 10 * 60)) {
    return json(429, { ok: false, error: 'Too many attempts. Wait a few minutes.' });
  }

  const ip        = request.headers.get('CF-Connecting-IP') || '';
  const userAgent = request.headers.get('User-Agent') || '';
  const signedAt  = new Date().toISOString();

  // The package text comes from the browser; check it against the page's own
  // price tables so a tampered price is flagged (never blocks a signature).
  const selectionVerified = selection ? await packageMatchesPage(env, sess.blueprintId, selection) : null;
  const record = {
    blueprintId: sess.blueprintId,
    email:       sess.email,
    name, title,
    ...(selection ? { selection, selectionVerified } : {}),
    signedAt, ip, userAgent,
  };

  // Persist the signature record. It is the legal audit trail, so it never
  // expires.
  try {
    await env.BLUEPRINT_AUTH.put(`signature:${sess.blueprintId}:${token}`, JSON.stringify(record));
  } catch (err) {
    console.error('signature write failed:', err && err.message);
    return json(502, { ok: false, error: 'Could not record the signature right now. Try again shortly.' });
  }

  // Best-effort rollup so the admin app's blueprint list can show signed
  // status with a single get instead of a prefix scan per blueprint.
  const rollup = env.BLUEPRINT_AUTH.put(`bpsigned:${sess.blueprintId}`, JSON.stringify(record)).catch(() => {});
  if (ctx && ctx.waitUntil) ctx.waitUntil(rollup);

  // Self-test sessions write the record but never email or celebrate.
  if (sess.selfTest) return json(200, { ok: true, skipped: 'self-test' });

  const slack = announceSignedBlueprint(env, { bpId: sess.blueprintId, name, title, selection }).catch((err) => console.error('slack signed', err && err.message));
  if (ctx && ctx.waitUntil) ctx.waitUntil(slack);

  await logActivity(env, ctx, { type: 'signed', entity: 'blueprint', id: sess.blueprintId, name: await bpDisplayName(env, sess.blueprintId), actor: sess.email, detail: `${name}${title ? ', ' + title : ''}${selection ? ' · ' + selection : ''}` }, request);

  const subject = `[Blueprint] ${sess.blueprintId} APPROVED by ${name} (${sess.email})`;
  const text =
    `Approval recorded for /${sess.blueprintId}/.\n\n` +
    `Signer: ${name}\n` +
    `Title:  ${title}\n` +
    (selection ? `Package: ${selection}${selectionVerified ? '' : ' (NOT matched to the proposal prices: check before invoicing)'}\n` : '') +
    `Email:  ${sess.email}\n` +
    `Time:   ${signedAt}\n` +
    `IP:     ${ip}\n` +
    `Agent:  ${userAgent}\n`;

  try {
    await notifyAdmin(env, { subject, text });
    return json(200, { ok: true });
  } catch (err) {
    // Record is already in KV; treat email failure as a 200 with a soft
    // warning so the client still gets confirmation. The signature stays.
    return json(200, { ok: true, emailError: err.message || 'send failed' });
  }
}

// ----------------------------------------------------------------------------
// Admin application — Google-authenticated area for the Uncap team.
//
// The root page (blueprint.uncap.com/) is the admin app. Sign-in is Google
// Identity Services: the page posts Google's ID token (a JWT) here, we
// verify the signature against Google's JWKS, require a verified
// @uncap.com address, and mint a KV-backed session carried by an HttpOnly
// __Host-bp_admin cookie. Because the cookie is scoped to the whole origin, the
// per-client blueprint gates can also mint preview sessions from it
// (POST /api/admin/bp-token), letting the team open any blueprint without
// the email-code step.
// ----------------------------------------------------------------------------

const ADMIN_SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

// __Host- prefix: the browser enforces Secure + Path=/ + no Domain, so a
// sibling subdomain can't set or overwrite this cookie for the apex host.
// (Renaming from the old bp_admin invalidates current admin sessions once;
// the team just re-signs in with Google.)
const ADMIN_COOKIE = '__Host-bp_admin';

// ── Admin hierarchy ───────────────────────────────────────────────────────
// Any @uncap.com Google account can sign in, but a new user stays "pending"
// until the super admin approves them. The super admin (denis) is the only
// one who can approve/revoke users and delete companies/discoveries.
// KV: adminuser:<email> → { email, name, picture, approved, approvedBy,
// approvedAt, createdAt, lastLoginAt }.
const SUPER_ADMIN_EMAIL = 'denis@uncap.com';
// Seeded teammates are auto-approved and land as Management (one tier below
// Admin). Not revocable or downgradable.
const SEED_MANAGEMENT = ['mj@uncap.com', 'vishal@uncap.com'];
// Teammates removed from the app entirely: blocked from signing in, denied all
// access, and purged from KV (record + sessions) when the Admin next opens Users.
// Reversible — remove an email here to let them request access again.
const REMOVED_ADMINS = ['ryan@uncap.com'];
const isSuperAdmin = (email) => (email || '').toString().toLowerCase() === SUPER_ADMIN_EMAIL;
const isRemovedAdmin = (email) => REMOVED_ADMINS.includes((email || '').toString().toLowerCase());

// Team roles, most to least privileged:
//   admin       — denis@uncap.com only. Manages users/roles + can do everything.
//   management  — approved by the Admin. Full content access + delete + reopen.
//   staff       — approved by the Admin. Create/edit/invite/view; no deletes.
//   pending     — signed in with @uncap.com but not approved. No access.
const ROLE_ADMIN = 'admin';
const ROLE_MANAGEMENT = 'management';
const ROLE_STAFF = 'staff';
const ROLE_PENDING = 'pending';
const ASSIGNABLE_ROLES = [ROLE_MANAGEMENT, ROLE_STAFF];

async function getAdminUser(env, email) {
  const e = (email || '').toString().toLowerCase();
  const raw = await env.BLUEPRINT_AUTH.get(`adminuser:${e}`);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

// Display names for teammate emails: one adminuser read per distinct email,
// falling back to the capitalized local part.
async function adminNames(env, emails) {
  const list = [...new Set(emails.map((e) => (e || '').toLowerCase()).filter((e) => e.includes('@')))];
  const recs = await Promise.all(list.map((e) => getAdminUser(env, e)));
  return new Map(list.map((e, k) => [e, (recs[k] && recs[k].name) || e.split('@')[0].replace(/^./, (ch) => ch.toUpperCase())]));
}

async function upsertAdminUser(env, email, patch) {
  const e = (email || '').toString().toLowerCase();
  const cur = (await getAdminUser(env, e)) || { email: e, approved: false, createdAt: new Date().toISOString() };
  const next = { ...cur, ...patch, email: e };
  await env.BLUEPRINT_AUTH.put(`adminuser:${e}`, JSON.stringify(next));
  return next;
}

// Resolve a role from an email + its record. Admin and seeded Management are
// computed; everyone else comes from the record. Legacy approved records with
// no explicit role default to Staff (the lower tier).
function roleFromRecord(email, u) {
  const e = (email || '').toString().toLowerCase();
  if (isRemovedAdmin(e)) return ROLE_PENDING;
  if (isSuperAdmin(e)) return ROLE_ADMIN;
  if (SEED_MANAGEMENT.includes(e)) return ROLE_MANAGEMENT;
  if (u && u.approved) return (u.role === ROLE_MANAGEMENT || u.role === ROLE_STAFF) ? u.role : ROLE_STAFF;
  return ROLE_PENDING;
}

const _roleMemo = new Map(); // email → { at, role } — 5s, so role edits still land fast
async function getAdminRole(env, email) {
  const e = (email || '').toString().toLowerCase();
  if (isRemovedAdmin(e)) return ROLE_PENDING;
  if (isSuperAdmin(e)) return ROLE_ADMIN;
  if (SEED_MANAGEMENT.includes(e)) return ROLE_MANAGEMENT;
  // The gate + handlers can resolve the same role several times per request.
  const hit = _roleMemo.get(e);
  if (hit && (Date.now() - hit.at) < 5000) return hit.role;
  const role = roleFromRecord(e, await getAdminUser(env, e));
  _roleMemo.set(e, { at: Date.now(), role });
  return role;
}

// Approved = holds any team role (Admin / Management / Staff), i.e. not pending.
async function adminIsApproved(env, email) {
  return (await getAdminRole(env, email)) !== ROLE_PENDING;
}

// Delete content + reopen signed blueprints: Admin or Management only.
async function adminCanDelete(env, email) {
  const r = await getAdminRole(env, email);
  return r === ROLE_ADMIN || r === ROLE_MANAGEMENT;
}

// Make sure the Admin and seeded Management teammates always exist as approved
// records with the right role so they show in the Users list before first
// sign-in.
async function seedAdminUsers(env) {
  const seeds = [[SUPER_ADMIN_EMAIL, ROLE_ADMIN], ...SEED_MANAGEMENT.map((e) => [e, ROLE_MANAGEMENT])];
  for (const [e, role] of seeds) {
    const u = await getAdminUser(env, e);
    if (!u || !u.approved || u.role !== role) {
      await upsertAdminUser(env, e, { approved: true, role, approvedBy: (u && u.approvedBy) || 'system', approvedAt: (u && u.approvedAt) || new Date().toISOString() });
    }
  }
}

// One-time cleanup after Revenues and P&L were removed from the app: drop
// the stored Shopify / QuickBooks / Gusto tokens, the P&L records, and any
// cached revenue responses. Flag-guarded; kicked off by the first approved
// admin request in each isolate until the flag is set.
let _finPurged = false;
// One-time reset Denis asked for: remove the Finncorp blueprint (and any
// leftover draft) and unlink it from the company, so it can be created fresh.
async function resetFinncorpBlueprint(env) {
  const kv = env.BLUEPRINT_AUTH;
  if (await kv.get('bpreset:finncorp:v1')) return;
  const co = await getCompany(env, 'finncorp');
  const ids = new Set(['finncorp', normalizeBlueprintId((co && co.blueprintId) || '')].filter((id) => id && !BLUEPRINT_REGISTRY.some((b) => b.id === id)));
  for (const id of ids) await purgeBlueprintDraft(env, id);
  if (co && co.blueprintId) { co.blueprintId = ''; await putCompany(env, co); }
  await kv.put('bpreset:finncorp:v1', '1');
}

// One-time publish Denis asked for: make the (re-created) Finncorp Template
// blueprint visible in the Finncorp portal. Logged like a publish from the
// editor; a no-op if there is no Finncorp Template blueprint.
async function publishFinncorpBlueprint(env) {
  const kv = env.BLUEPRINT_AUTH;
  if (await kv.get('bppublish:finncorp:v1')) return;
  const draft = await blueprintDraft(env, 'finncorp');
  if (templateEntry(draft) && !draft.ready) {
    draft.ready = true;
    await kv.put('bp:finncorp', JSON.stringify(draft));
    await logActivity(env, null, { type: 'status', entity: 'blueprint', id: 'finncorp', name: draft.name || 'Finncorp', actor: SUPER_ADMIN_EMAIL, detail: 'Template blueprint published' });
  }
  await kv.put('bppublish:finncorp:v1', '1');
}

// One-time contact name fixes Denis asked for (names aren't editable in the
// admin). Each renames one contact, by email or the company's Client Lead, on
// the company and the contact snapshots its blueprint and discovery took at
// creation (including their lead-name label); flag-guarded, so each runs once.
// A fix waits (flag unset) until its company exists.
const CONTACT_FIXES = [
  { flag: 'coname:marketlab:v1', id: 'marketlab', email: 'joel.shoemaker@marketlab.com', name: 'Joel Shoemaker' },
  { flag: 'coname:moynihanlumber:v1', id: 'moynihanlumber', lead: true, name: 'Warren Herrera' },
  { flag: 'coname:farmersequip:v2', id: 'farmersequip', email: 'rstrachan@farmersequip.com', name: 'Ryan Strachan' },
];
async function applyContactFixes(env) {
  const kv = env.BLUEPRINT_AUTH;
  for (const f of CONTACT_FIXES) {
    if (await kv.get(f.flag)) continue;
    const [co, draft] = await Promise.all([getCompany(env, f.id), blueprintDraft(env, f.id)]);
    if (!co) continue;
    const email = (f.lead ? (co.leadContact && co.leadContact.email) : f.email || '').toLowerCase();
    const isIt = (c) => !!c && (c.email || '').toLowerCase() === email;
    const fix = (c) => (isIt(c) ? { ...c, name: f.name } : c);
    const discId = co.discoveryHandle ? await kv.get(`dischandle:${co.discoveryHandle}`) : null;
    const disc = discId ? JSON.parse((await kv.get(`discovery:${discId}`)) || 'null') : null;
    await Promise.all([
      putCompany(env, { ...co, leadContact: fix(co.leadContact), contacts: (co.contacts || []).map(fix) }),
      draft && writeDraft(env, f.id, { ...draft, ...(isIt(draft.leadContact) ? { leadClient: f.name } : {}), leadContact: fix(draft.leadContact), associatedContacts: (draft.associatedContacts || []).map(fix) }),
      disc && kv.put(`discovery:${discId}`, JSON.stringify({ ...disc, ...(isIt(disc.leadContact) ? { client: f.name } : {}), leadContact: fix(disc.leadContact), associatedContacts: (disc.associatedContacts || []).map(fix) })),
    ]);
    await kv.put(f.flag, '1');
  }
}

// One-time company fixes Denis asked for. A row can move the company to
// Declined (Hub access off, exactly as the company page's Decline button does)
// and/or rename it on the company and its blueprint record, set its address,
// make a contact (by email) the Client Lead, the person shown on the
// blueprint cover as the signer, or set its blueprint's expiration date
// (YYYY-MM-DD, the cover's "Valid through"). Flag-guarded, so each runs once;
// a later edit or Restore from the company page sticks.
const COMPANY_FIXES = [
  { flag: 'codecline:finncorp:v1', id: 'finncorp', declined: true },
  { flag: 'codecline:seesinc:v1', id: 'seesinc', declined: true },
  { flag: 'codecline:kvalinc:v1', id: 'kvalinc', declined: true },
  { flag: 'corename:winstonrods:v1', id: 'winstonrods', name: 'Winston Rod' },
  { flag: 'codecline:gabrielny:v1', id: 'gabrielny', declined: true },
  { flag: 'corename:dfelectrical:v1', id: 'dfelectrical', name: 'DF Electrical' },
  { flag: 'coaddr:dfelectrical:v1', id: 'dfelectrical', address: '1810 W. Winton Ave, Hayward, CA 94545-1232' },
  { flag: 'colead:northwest:v1', id: 'northwest', lead: 'jscott@northwest.ca' },
  { flag: 'bpexp:oherron:v1', id: 'oherron', expires: '2026-12-05' },
  { flag: 'bpexp:recycleaway:v1', id: 'recycleaway', expires: '2026-11-30' },
  { flag: 'bpexp:metalfluids:v1', id: 'metalfluids', expires: '2026-12-31' },
  { flag: 'bpexp:northwest:v1', id: 'northwest', expires: '2026-12-11' },
  { flag: 'bpexp:marketlab:v1', id: 'marketlab', expires: '2026-12-15' },
  { flag: 'bpexp:farmersequip:v1', id: 'farmersequip', expires: '2026-12-31' },
  { flag: 'codecline:laresdental:v1', id: 'laresdental', declined: true },
];
// The company record with `email` as its Client Lead: that contact is promoted
// (or added) and the previous lead stays on as a regular contact.
function withLead(co, email) {
  const all = [co.leadContact, ...(co.contacts || [])].filter(Boolean);
  const lead = all.find((c) => (c.email || '').toLowerCase() === email) || { email, name: '', title: '' };
  return { ...co, leadContact: lead, contacts: all.filter((c) => c !== lead) };
}
async function applyCompanyFixes(env) {
  const kv = env.BLUEPRINT_AUTH;
  for (const f of COMPANY_FIXES) {
    if (await kv.get(f.flag)) continue;
    const co = await getCompany(env, f.id);
    if (co) {
      const base = f.lead ? withLead(co, f.lead) : co;
      const next = { ...base, ...(f.declined ? { declined: true } : {}), ...(f.name ? { name: f.name } : {}), ...(f.address ? { address: f.address } : {}) };
      await putCompany(env, next);
      if (f.declined && !co.declined) await logActivity(env, null, { type: 'deleted', entity: 'company', id: co.id, name: co.name, actor: SUPER_ADMIN_EMAIL, detail: 'Declined — Hub access disabled' });
      const draft = f.name && co.blueprintId ? await blueprintDraft(env, co.blueprintId) : null;
      if (draft) await writeDraft(env, draft.id, { ...draft, name: f.name });
    }
    if (f.expires) {
      const bid = normalizeBlueprintId((co && co.blueprintId) || f.id);
      await kv.put(`bpmeta:${bid}`, JSON.stringify({ ...(await getBpMeta(env, bid)), expiresAt: f.expires }));
    }
    await kv.put(f.flag, '1');
  }
}

// One-time: signatures used to expire after a year. Re-save every signature
// and signed rollup that still carries an expiry without one, so the legal
// audit trail is kept for good. Flag-guarded (sigkeep:v1).
async function keepSignaturesV1(env) {
  const kv = env.BLUEPRINT_AUTH;
  if (await kv.get('sigkeep:v1')) return;
  const keys = (await Promise.all(['signature:', 'bpsigned:'].map((p) => listAllKeys(env, p)))).flat().filter((k) => k.expiration);
  for (let i = 0; i < keys.length; i += 50) {
    await Promise.all(keys.slice(i, i + 50).map(async (k) => {
      const v = await kv.get(k.name);
      if (v) await kv.put(k.name, v);
    }));
  }
  await kv.put('sigkeep:v1', '1');
}

async function purgeFinancialData(env) {
  const kv = env.BLUEPRINT_AUTH;
  if (await kv.get('finpurge:v1')) return;
  const prefixes = ['pnlexp:', 'pnlplan:', 'shopify:', 'qbo:', 'gusto:', 'revcache:v3:/api/admin/revenue', 'revcache:v3:/api/admin/pnl'];
  const lists = await Promise.all(prefixes.map((prefix) => kv.list({ prefix, limit: 1000 })));
  await Promise.all(lists.flatMap((l) => l.keys.map((k) => kv.delete(k.name))));
  await kv.put('finpurge:v1', '1');
}

// ── Read-through cache (stale-while-revalidate) ──────────────────────────
// Heavy admin reads (pipeline board, activity feeds) are cached in KV and
// served stale-while-revalidate: a value younger than FRESH is returned as
// is; an older-but-usable value is returned instantly while a background
// refresh runs (ctx.waitUntil). ?refresh=1 forces a live recompute.
const CACHE_FRESH_MS = 5 * 60 * 1000;        // serve without revalidating
const CACHE_MAX_MS = 24 * 60 * 60 * 1000;    // usable-but-stale ceiling
const CACHE_TTL_SEC = 7 * 24 * 60 * 60;      // KV row lifetime

// Stable cache key from the request path + query (minus the refresh flag).
function swrCacheKey(url) {
  const p = new URLSearchParams(url.search);
  p.delete('refresh');
  p.sort();
  // Bump the version when the response shape changes so old bodies are ignored.
  return `revcache:v3:${url.pathname}?${p.toString()}`;
}

// Per-isolate short-TTL memo of the full company list (see listCompanies).
// Every admin list endpoint scans company: + N gets; caching that for a few
// seconds turns repeated per-request scans into one. Held as a serialized
// string so each read re-parses into a fresh copy (callers mutate results).
let _coCacheAt = 0;
let _coCacheJson = null;
const CO_CACHE_MS = 5000;

// The pipeline board + company-list memo are cached; drop them whenever a
// company changes so every admin view reflects adds/edits/declines/deletes
// immediately on next load.
async function bustPipelineCache(env) {
  _coCacheAt = 0; _coCacheJson = null;
  _companyMemo.clear();
  await env.BLUEPRINT_AUTH.delete('revcache:v3:/api/admin/pipeline?').catch(() => {});
}

// Wrap a handler (which returns a Response) with the SWR cache. Only 200/ok
// bodies are cached, so a transient failure never gets pinned.
async function swrCached(request, env, ctx, compute, opts) {
  const freshMs = (opts && opts.freshMs) || CACHE_FRESH_MS;
  const url = new URL(request.url);
  const force = url.searchParams.get('refresh') === '1';
  const key = swrCacheKey(url);

  let cached = null;
  if (!force) {
    try { cached = JSON.parse((await env.BLUEPRINT_AUTH.get(key)) || 'null'); } catch { cached = null; }
  }
  const now = Date.now();
  const age = cached ? now - (cached.at || 0) : Infinity;

  const withMeta = (bodyStr, at, stale) => {
    let obj;
    try { obj = JSON.parse(bodyStr); } catch { return json(200, { ok: true }); }
    obj.cachedAt = at;
    obj.cacheAgeMs = Date.now() - at;
    obj.stale = stale;
    return json(200, obj);
  };

  const recompute = async () => {
    const resp = await compute();
    const text = await resp.clone().text();
    let ok = false, partial = false;
    try { const b = JSON.parse(text); ok = b.ok === true; partial = b.partial === true; } catch { ok = false; }
    // Never cache a partial read (a source errored, so a total is under-counted)
    // — otherwise a transient hiccup gets pinned and shows a wrong number until
    // a manual refresh. Leaving it uncached means the next load retries live.
    if (resp.status === 200 && ok && !partial) {
      await env.BLUEPRINT_AUTH.put(key, JSON.stringify({ at: Date.now(), body: text }), { expirationTtl: CACHE_TTL_SEC }).catch(() => {});
    }
    return { resp, text };
  };

  // Fresh enough: straight from cache.
  if (cached && age < freshMs) return withMeta(cached.body, cached.at, false);

  // Usable but stale: serve now, refresh in the background.
  if (cached && age < CACHE_MAX_MS) {
    if (ctx && ctx.waitUntil) ctx.waitUntil(recompute().catch(() => {}));
    return withMeta(cached.body, cached.at, true);
  }

  // Cold cache or forced: compute live.
  const { resp, text } = await recompute();
  let obj;
  try { obj = JSON.parse(text); } catch { return resp; }
  obj.cachedAt = Date.now();
  obj.cacheAgeMs = 0;
  obj.stale = false;
  return json(resp.status, obj);
}

// Google OAuth "Web application" Client ID. This is a public identifier
// (it ships in the login page HTML anyway), so hardcoding is safe — and
// necessary, because deploys run `wrangler deploy --keep-vars`, meaning
// wrangler.toml var edits never reach the running worker. A
// GOOGLE_CLIENT_ID var set in the Cloudflare dashboard wins over this.
const GOOGLE_CLIENT_ID_FALLBACK = '';

function getGoogleClientId(env) {
  return ((env.GOOGLE_CLIENT_ID || GOOGLE_CLIENT_ID_FALLBACK) + '').trim();
}

// Registry of shipped blueprints (the static folders under public/).
// Drafts created from the admin app live in KV under bp:<slug> and are
// appended to this list by handleAdminBlueprints.
// Acquisition channel a blueprint came through — set at creation and editable
// from the dashboard, stored in bpmeta:<id>.channel.
const BP_CHANNELS = ['Partner', 'Inbound', 'Outbound', 'Referral', 'Events'];

const BLUEPRINT_REGISTRY = [
  { id: 'mitutoyo',         dir: 'Mitutoyo',         name: 'Mitutoyo',          num: '001', channel: 'Inbound' },
  { id: 'wichelt',          dir: 'wichelt',          name: 'Wichelt Imports',   num: '002', channel: 'Inbound' },
  { id: 'elevateoralcare',  dir: 'ElevateOralCare',  name: 'Elevate Oral Care', num: '003', channel: 'Partner' },
  { id: 'valveman',         dir: 'ValveMan',         name: 'ValveMan',          num: '004', channel: 'Outbound' },
  { id: 'benami',           dir: 'Ben-Ami',          name: 'Ben-Ami',           num: '005', channel: 'Partner' },
  { id: 'anatomywarehouse', dir: 'AnatomyWarehouse', name: 'Anatomy Warehouse', num: '006', channel: 'Partner' },
  { id: 'sperscientific',   dir: 'SperScientific',   name: 'Sper Scientific',   num: '007', channel: 'Inbound' },
  { id: 'gpscity',          dir: 'GPSCity',          name: 'GPS City',          num: '008', channel: 'Partner' },
  { id: 'tucsonalternator', dir: 'TucsonAlternator', name: 'Tucson Alternator', num: '009', channel: 'Referral' },
  { id: 'elycattleman',     dir: 'ElyCattleman',     name: 'Ely Cattleman',     num: '010', channel: 'Inbound' },
  { id: 'vivo',             dir: 'VIVO',             name: 'VIVO',              num: '011', channel: 'Inbound' },
  { id: 'weedooboats',      dir: 'Weedoo',           name: 'Weedoo Greenboat',  num: '012', channel: 'Inbound' },
  { id: 'cartoncraftsupply', dir: 'CartonCraftSupply', name: 'Carton Craft Supply', num: '013', channel: 'Inbound' },
  { id: 'uncap', dir: 'Uncap', name: 'Uncap (Demo)', num: '014', channel: 'Inbound' },
  { id: 'hydra-powersystems', dir: 'HydraPower', name: 'Hydra-Power Systems', num: '015', channel: 'Inbound' },
  { id: 'trusty-cook', dir: 'TrustyCook', name: 'Trusty-Cook', num: '016', channel: 'Inbound' },
  { id: 'qpfeed', dir: 'QPFeed', name: 'QP Feed', num: '017', channel: 'Inbound' },
  { id: 'parmancorp', dir: 'Parman', name: 'Parman', num: '018', channel: 'Inbound' },
  { id: 'kvalinc', dir: 'KVAL', name: 'KVAL', num: '019', channel: 'Inbound' },
  { id: 'amsperformance', dir: 'AMS', name: 'AMS Performance', num: '020', channel: 'Inbound' },
  { id: 'tab', dir: 'TAB', name: 'TAB', num: '021', channel: 'Inbound' },
  { id: 'hydrochemsystems', dir: 'HCS', name: 'Hydro-Chem Systems', num: '022', channel: 'Inbound' },
  { id: 'northwest', dir: 'NorthWest', name: 'The North West Company', num: '023', channel: 'Inbound' },
  { id: 'recycleaway', dir: 'RecycleAway', name: 'Recycle Away', num: '024', channel: 'Inbound' },
  { id: 'wensco', dir: 'Wensco', name: 'WENSCO', num: '025', channel: 'Inbound' },
  { id: 'oakwoodveneer', dir: 'OakwoodVeneer', name: 'Oakwood Veneer', num: '026', channel: 'Inbound' },
  { id: 'libertysystems', dir: 'LibertySystems', name: 'Liberty Systems', num: '027', channel: 'Inbound' },
  { id: 'jonathangreen', dir: 'JonathanGreen', name: 'Jonathan Green', num: '028', channel: 'Inbound' },
  { id: 'seesinc', dir: 'SeesInc', name: 'SEES', num: '029', channel: 'Inbound' },
];

// ── Blueprint Template (admin: Sales → Template) ─────────────────────────
// New blueprints render the Template design frozen at the version current
// when they were created: public/BlueprintTemplate/v<N>/ (images shared in
// public/BlueprintTemplate/assets/). Editing the Template = copy the latest
// vN to v(N+1), edit that, bump TEMPLATE_VERSION; older versions stay put so
// a sent or signed proposal never changes under the client. Client facts
// (company, contacts, palette, logo, number, dates) and the wireframe copy
// pulled from the company website (bp.site) reach the page via bp-token.
const TEMPLATE_VERSION = 4;
const TEMPLATE_PREVIEW_ID = 'template';
// Template blueprints customized for one client: a copy of their frozen
// version under BlueprintTemplate/clients/<id>/. The record, ready gate,
// number, and website copy stay exactly as for any Template blueprint.
const TEMPLATE_CUSTOM = new Set(['gabrielny', 'finncorp', 'kelleysupply', 'marketlab', 'moynihanlumber', 'winstonrods', 'benshaw', 'cctd', 'oherron', 'dfelectrical', 'farmersequip', 'metalfluids', 'walex', 'laresdental', 'rollostiresandwheels', 'waterpallets', 'spring-fill', 'goldenlinkinc']);
function templateEntry(draft) {
  const v = draft ? parseInt(draft.templateVersion, 10) : 0;
  if (!(v > 0)) return null;
  const dir = TEMPLATE_CUSTOM.has(draft.id) ? `BlueprintTemplate/clients/${draft.id}` : `BlueprintTemplate/v${v}`;
  return { id: draft.id, dir, name: draft.name || draft.id, num: '', template: true };
}
const templatePreviewEntry = () => ({ id: TEMPLATE_PREVIEW_ID, dir: `BlueprintTemplate/v${TEMPLATE_VERSION}`, name: 'Template', num: '', template: true });
// Sample client the admin Template preview renders with: a made-up industrial
// distributor, with its own logo and website copy so every frame reads real.
const TEMPLATE_DEMO_COMPANY = {
  name: 'Northwind Industrial Supply', address: '1200 Commerce Drive · Columbus, OH 43215',
  lead: { name: 'Jordan Ellis', title: 'VP of Operations', email: '' },
  palette: { prime: '#1F4E79', accent: '#E8A317' }, logoUrl: '/BlueprintTemplate/assets/demo-logo.svg',
};
const TEMPLATE_DEMO_SITE = {
  announcement: 'Free freight on orders over $500', nav: ['Safety', 'Fasteners', 'Power Tools', 'Material Handling', 'Brands'],
  mega: [
    { h: 'Safety', items: ['Gloves', 'Eye Protection', 'Hi-Vis Apparel', 'Respirators'] },
    { h: 'Fasteners', items: ['Hex Bolts', 'Anchors', 'Washers', 'Threaded Rod'] },
    { h: 'Power Tools', items: ['Drills', 'Grinders', 'Saws', 'Batteries'] },
  ],
  featured: ['Same-Day Shipping', 'Bulk Pricing', 'Download Catalog'],
  hero: { eyebrow: 'New · 2026 MRO Catalog', title: 'Keep the line', titleSerif: 'running.', cta: 'Shop safety' },
  finder: ['Category', 'Brand', 'Size'], brands: ['3M', 'Milwaukee', 'DeWalt', 'Honeywell', 'Ansell', 'Stanley'],
  products: [
    { name: 'Cut-Resistant Gloves, 12 pk', price: '$42.10' }, { name: 'Safety Glasses, Clear', price: '$6.40' },
    { name: 'M18 Hammer Drill Kit', price: '$289.00' }, { name: 'Grade 8 Hex Bolts, 50 pk', price: '$24.60' },
    { name: 'Hi-Vis Vest, Class 2', price: '$11.90' }, { name: 'N95 Respirators, 20 pk', price: '$31.50' },
    { name: '4.5" Angle Grinder', price: '$129.00' }, { name: 'Wedge Anchors, 25 pk', price: '$18.20' },
  ],
  pdp: { sub: 'ANSI A4 · Size L', specs: [['SKU', 'NW-GL-4412'], ['Cut level', 'ANSI A4'], ['Coating', 'Nitrile'], ['Pack', '12 pairs']],
    why: ['ANSI A4 cut protection with nitrile grip.', 'Account pricing and NET terms at login.', 'In stock in Columbus, ships today.'] },
  trust: ['Ships same day', 'NET 30 terms', 'Since 1962'],
  review: 'We order every Monday and it is on the dock by Tuesday. Never a missed shipment.',
  story: 'Since 1962, Northwind keeps plants, contractors, and facilities stocked with the MRO supplies they run on.',
  est: 'EST. 1962',
  about: { eyebrow: 'EST. 1962 · COLUMBUS, OH', title: 'Stocked for', titleSerif: 'the long haul.', location: 'COLUMBUS, OH · HQ',
    manifesto: 'The right supplies, in stock and on the truck the same day.', stats: [['60+', 'Years'], ['40k', 'SKUs'], ['3', 'Warehouses']] },
  blog: { tag: 'SAFETY · 6 MIN', featured: 'Choosing the right cut level.', articles: ['Glove sizing for crews', 'Fastener grades, explained', 'Building a PPE program'] },
  searchExample: 'cut resistant gloves size large', erp: 'Epicor P21', platform: 'Magento',
};

function getCookie(request, name) {
  const header = request.headers.get('Cookie') || '';
  const m = header.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
  return m ? m[1] : '';
}

// CSRF guard for cookie-authenticated mutations. Browsers attach an Origin
// header to cross-site POSTs; we compare it to our own host. Fails closed:
// if Origin is absent we fall back to Referer, and if neither is present we
// reject (rather than the old fail-open behaviour).
function sameOrigin(request) {
  const host = new URL(request.url).host;
  const origin = request.headers.get('Origin');
  if (origin) {
    try { return new URL(origin).host === host; } catch { return false; }
  }
  const referer = request.headers.get('Referer');
  if (referer) {
    try { return new URL(referer).host === host; } catch { return false; }
  }
  return false;
}

async function getAdminSession(request, env) {
  const token = getCookie(request, ADMIN_COOKIE);
  if (!/^[a-f0-9]{48}$/.test(token)) return null;
  // Request-scoped memo: the /api/admin/* gate and most handlers each resolve
  // the session, which used to cost 2-3 identical KV reads per request.
  if (request.__adminSessP) return request.__adminSessP;
  request.__adminSessP = (async () => {
    const raw = await env.BLUEPRINT_AUTH.get(`admin_session:${token}`);
    if (!raw) return null;
    try { return { token, ...JSON.parse(raw) }; } catch { return null; }
  })();
  return request.__adminSessP;
}

function handleAdminConfig(env) {
  return json(200, { ok: true, googleClientId: getGoogleClientId(env) });
}

// Per-blueprint operational metadata (bpmeta:<id>): expiration date and
// the disabled switch. Applies to shipped blueprints and drafts alike.
async function getBpMeta(env, id) {
  const raw = await env.BLUEPRINT_AUTH.get(`bpmeta:${id}`);
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { return {}; }
}

// expiresAt is a YYYY-MM-DD date; the blueprint stays valid through the
// end of that day (UTC).
function isBpExpired(meta) {
  if (!meta || !meta.expiresAt) return false;
  const t = Date.parse(meta.expiresAt + 'T23:59:59Z');
  return Number.isFinite(t) && Date.now() > t;
}

async function handleAdminBlueprintMeta(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });

  let body;
  try { body = await request.json(); }
  catch { return json(400, { ok: false, error: 'Invalid JSON' }); }

  const id = normalizeBlueprintId(body.blueprintId);
  const known = BLUEPRINT_REGISTRY.some((b) => b.id === id) || !!(await env.BLUEPRINT_AUTH.get(`bp:${id}`));
  if (!known) return json(404, { ok: false, error: 'Unknown blueprint' });

  const meta = await getBpMeta(env, id);
  if (typeof body.expiresAt !== 'undefined') {
    const expiresAt = (body.expiresAt || '').toString().trim();
    if (expiresAt && !/^\d{4}-\d{2}-\d{2}$/.test(expiresAt)) {
      return json(400, { ok: false, error: 'Expiration must be a YYYY-MM-DD date' });
    }
    meta.expiresAt = expiresAt;
  }
  if (typeof body.disabled !== 'undefined') {
    meta.disabled = !!body.disabled;
  }
  if (typeof body.channel !== 'undefined') {
    const channel = (body.channel || '').toString().trim();
    if (channel && !BP_CHANNELS.includes(channel)) return json(400, { ok: false, error: 'Invalid channel' });
    meta.channel = channel;
  }
  meta.updatedAt = new Date().toISOString();
  meta.updatedBy = sess.email;

  await env.BLUEPRINT_AUTH.put(`bpmeta:${id}`, JSON.stringify(meta));
  const metaName = await bpDisplayName(env, id);
  if (typeof body.disabled !== 'undefined') {
    await logActivity(env, null, { type: 'status', entity: 'blueprint', id, name: metaName, actor: sess.email, detail: meta.disabled ? 'Put on hold (disabled)' : 'Re-enabled' }, request);
  } else if (typeof body.expiresAt !== 'undefined') {
    await logActivity(env, null, { type: 'edited', entity: 'blueprint', id, name: metaName, actor: sess.email, detail: meta.expiresAt ? `Expiration set to ${meta.expiresAt}` : 'Expiration cleared' }, request);
  } else if (typeof body.channel !== 'undefined') {
    await logActivity(env, null, { type: 'edited', entity: 'blueprint', id, name: metaName, actor: sess.email, detail: meta.channel ? `Channel set to ${meta.channel}` : 'Channel cleared' }, request);
  }
  return json(200, { ok: true, meta: { expiresAt: meta.expiresAt || '', disabled: !!meta.disabled, channel: meta.channel || '', expired: isBpExpired(meta) } });
}

// Per-blueprint Terms of Service override (bptos:<id>): a JSON array of
// { num, title, items: [{ label, body }] } sections which, once explicitly
// saved, replaces the standard Master Services Agreement body wherever
// that blueprint's terms are shown (sign modal, print modes). Each
// section's sub-points (2.1, (a), (b)...) are their own item so they can
// be edited individually. Nothing is saved here automatically — the admin
// GET below pre-fills the standard text purely so the editor never looks
// blank; a blueprint's live rendering is unaffected until an admin
// actually clicks Save.
function sanitizeTosSections(raw) {
  if (!Array.isArray(raw)) return null;
  const out = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const num = (item.num || '').toString().trim().slice(0, 10);
    const title = (item.title || '').toString().trim().slice(0, 200);
    const items = [];
    const rawItems = Array.isArray(item.items) ? item.items : null;
    if (rawItems) {
      for (const it of rawItems) {
        if (!it || typeof it !== 'object') continue;
        const label = (it.label || '').toString().trim().slice(0, 20);
        const body = (it.body || '').toString().slice(0, 20_000);
        if (!label && !body) continue;
        items.push({ label, body });
        if (items.length >= 200) break;
      }
    }
    if (!title && !items.length) continue;
    out.push({ num, title, items });
    if (out.length >= 100) break;
  }
  return out;
}

async function getBpTosSections(env, id) {
  const raw = await env.BLUEPRINT_AUTH.get(`bptos:${id}`);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed.sections) ? parsed.sections : null;
  } catch { return null; }
}

async function handleAdminGetTos(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  const id = normalizeBlueprintId(new URL(request.url).searchParams.get('bp'));
  const saved = await getBpTosSections(env, id);
  return json(200, {
    ok: true,
    blueprintId: id,
    sections: saved || DEFAULT_MSA_SECTIONS,
    isDefault: !saved,
    hasHardcodedTerms: BLUEPRINTS_WITH_HARDCODED_TERMS.includes(id),
  });
}

async function handleAdminSaveTos(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });

  let body;
  try { body = await request.json(); }
  catch { return json(400, { ok: false, error: 'Invalid JSON' }); }

  const id = normalizeBlueprintId(body.blueprintId);
  const known = BLUEPRINT_REGISTRY.some((b) => b.id === id) || !!(await env.BLUEPRINT_AUTH.get(`bp:${id}`));
  if (!known) return json(404, { ok: false, error: 'Unknown blueprint' });

  const sections = sanitizeTosSections(body.sections);
  if (sections && sections.length) {
    await env.BLUEPRINT_AUTH.put(`bptos:${id}`, JSON.stringify({ sections }));
  } else {
    // Empty save = revert to this blueprint's own default rendering.
    await env.BLUEPRINT_AUTH.delete(`bptos:${id}`);
  }
  await logActivity(env, null, { type: 'edited', entity: 'blueprint', id, name: await bpDisplayName(env, id), actor: sess.email, detail: (sections && sections.length) ? 'Terms of Service updated' : 'Terms reverted to standard' }, request);
  return json(200, { ok: true, blueprintId: id, sections: sections && sections.length ? sections : DEFAULT_MSA_SECTIONS, isDefault: !(sections && sections.length) });
}

// Sets or clears the bpsigned:<id> rollup directly, for the admin
// dashboard's status dropdown — used both to mark a blueprint signed when
// the client signed a physical/paper copy instead of the digital flow,
// and to move a blueprint back to Open (clears the recorded signature).
async function handleAdminMarkSigned(request, env, ctx) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });

  let body;
  try { body = await request.json(); }
  catch { return json(400, { ok: false, error: 'Invalid JSON' }); }

  const id = normalizeBlueprintId(body.blueprintId);
  const known = BLUEPRINT_REGISTRY.some((b) => b.id === id) || !!templateEntry(await blueprintDraft(env, id));
  if (!known) return json(404, { ok: false, error: 'Unknown blueprint' });

  if (body.signed === false) {
    // Clearing a recorded signature (reopen) is a destructive action: Admin
    // or Management only.
    if (!(await adminCanDelete(env, sess.email))) {
      return json(403, { ok: false, error: 'Only Admin or Management can reopen a signed blueprint.' });
    }
    await env.BLUEPRINT_AUTH.delete(`bpsigned:${id}`);
    await logActivity(env, null, { type: 'status', entity: 'blueprint', id, name: await bpDisplayName(env, id), actor: sess.email, detail: 'Marked open (signature cleared)' }, request);
    return json(200, { ok: true, blueprintId: id, signature: null });
  }

  // A manual mark never replaces a client's real digital signature (it is the
  // audit trail, and it gates the signed-deal incentives).
  const existing = await env.BLUEPRINT_AUTH.get(`bpsigned:${id}`, 'json').catch(() => null);
  if (existing && existing.email) return json(409, { ok: false, error: 'This blueprint already has a digital signature.' });

  const record = {
    blueprintId: id,
    email: '',
    name: (body.name || '').toString().trim().slice(0, 200) || 'Signed on paper (manual entry)',
    title: (body.title || '').toString().trim().slice(0, 200) || 'Manual entry',
    signedAt: new Date().toISOString(),
    ip: '',
    userAgent: 'manual-admin-entry',
  };
  await env.BLUEPRINT_AUTH.put(`bpsigned:${id}`, JSON.stringify(record));
  await logActivity(env, null, { type: 'signed', entity: 'blueprint', id, name: await bpDisplayName(env, id), actor: sess.email, detail: 'Marked signed (on paper)' }, request);
  const slack = announceSignedBlueprint(env, { bpId: id, name: (body.name || '').toString().trim().slice(0, 200), title: (body.title || '').toString().trim().slice(0, 200), paper: true })
    .catch((err) => console.error('slack signed', err && err.message));
  if (ctx && ctx.waitUntil) ctx.waitUntil(slack);
  return json(200, { ok: true, blueprintId: id, signature: record });
}

// Public — no session needed, it's just legal copy. Unlike the admin GET,
// this does NOT synthesize defaults: only an actually-saved override is
// returned, so a blueprint nobody has edited keeps rendering its own
// terms (including any hardcoded `terms` prop customization) exactly as
// it always has.
async function handlePublicTos(request, env) {
  const id = normalizeBlueprintId(new URL(request.url).searchParams.get('bp'));
  const sections = await getBpTosSections(env, id);
  return json(200, { ok: true, blueprintId: id, sections });
}

// In-memory JWKS cache. Workers isolates live long enough that this saves
// a Google fetch on most logins; a kid miss forces a refresh so key
// rotation self-heals.
let googleJwks = { keys: null, fetchedAt: 0 };

function b64urlToBytes(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  const pad = s.length % 4 ? '='.repeat(4 - (s.length % 4)) : '';
  const bin = atob(s + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function verifyGoogleIdToken(credential, clientId) {
  const parts = (credential || '').split('.');
  if (parts.length !== 3) throw new Error('Malformed credential');
  const dec = new TextDecoder();
  const header  = JSON.parse(dec.decode(b64urlToBytes(parts[0])));
  const payload = JSON.parse(dec.decode(b64urlToBytes(parts[1])));

  // Pin the algorithm: we only ever verify RS256, so reject anything else
  // up front (defence-in-depth against alg-confusion / alg:none tokens).
  if (header.alg !== 'RS256') throw new Error('Unexpected token algorithm');

  const now = Date.now();
  const stale = !googleJwks.keys || now - googleJwks.fetchedAt > 60 * 60 * 1000;
  const kidMissing = googleJwks.keys && !googleJwks.keys.some((k) => k.kid === header.kid);
  // A forged `kid` would otherwise force a Google fetch on every request;
  // only honor a kid-miss refetch at most once a minute.
  const kidRefetchOk = kidMissing && (now - googleJwks.fetchedAt > 60 * 1000);
  if (stale || kidRefetchOk) {
    const resp = await fetch('https://www.googleapis.com/oauth2/v3/certs');
    if (!resp.ok) throw new Error('Could not fetch Google signing keys');
    const jwks = await resp.json();
    googleJwks = { keys: jwks.keys || [], fetchedAt: now };
  }
  const jwk = googleJwks.keys.find((k) => k.kid === header.kid);
  if (!jwk) throw new Error('Unknown signing key');

  const key = await crypto.subtle.importKey(
    'jwk', jwk,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false, ['verify']
  );
  const valid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5', key,
    b64urlToBytes(parts[2]),
    new TextEncoder().encode(parts[0] + '.' + parts[1])
  );
  if (!valid) throw new Error('Invalid signature');

  if (payload.aud !== clientId) throw new Error('Token audience mismatch');
  if (payload.iss !== 'https://accounts.google.com' && payload.iss !== 'accounts.google.com') {
    throw new Error('Unexpected token issuer');
  }
  if ((payload.exp || 0) * 1000 < now - 60_000) throw new Error('Token expired');
  if (!payload.email || payload.email_verified !== true) throw new Error('Email not verified');
  return payload;
}

async function handleGoogleLogin(request, env) {
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  // Verifying a credential can trigger an outbound Google JWKS fetch on an
  // unknown key id; cap attempts per IP so a forged-kid flood can't amplify.
  const ip = clientIp(request);
  if (!memoryLimit(`glogin:${ip}`, 30, 10 * 60)) {
    return json(429, { ok: false, error: 'Too many attempts. Wait a few minutes and try again.' });
  }
  const clientId = getGoogleClientId(env);
  if (!clientId) return json(503, { ok: false, error: 'Google login is not configured yet' });

  let body;
  try { body = await request.json(); }
  catch { return json(400, { ok: false, error: 'Invalid JSON' }); }

  let payload;
  try { payload = await verifyGoogleIdToken((body.credential || '').toString(), clientId); }
  catch (err) { return json(401, { ok: false, error: err.message || 'Could not verify Google sign-in' }); }

  const email = payload.email.toLowerCase();
  if (!email.endsWith('@uncap.com')) {
    return json(403, { ok: false, error: 'Reserved for the Uncap team (@uncap.com).' });
  }
  // Require the Google Workspace hosted-domain claim: a consumer Google
  // account created on an @uncap.com address (e.g. a departed employee's,
  // or a look-alike) carries no `hd`, so this blocks impersonation that the
  // email suffix alone would allow. The hardcoded owner + seeded managers
  // are exempt so a Workspace quirk can never lock them out.
  const isSeeded = isSuperAdmin(email) || SEED_MANAGEMENT.includes(email);
  if (!isSeeded && payload.hd !== 'uncap.com') {
    return json(403, { ok: false, error: 'Use your managed uncap.com Google Workspace account.' });
  }
  if (isRemovedAdmin(email)) {
    return json(403, { ok: false, error: 'This account no longer has access.' });
  }

  // Record every teammate who signs in so the Admin can approve them.
  // Admin + seeded Management are approved on sight, with their role stamped.
  const seedRole = isSuperAdmin(email) ? ROLE_ADMIN : (SEED_MANAGEMENT.includes(email) ? ROLE_MANAGEMENT : '');
  await upsertAdminUser(env, email, {
    name: payload.name || '', picture: payload.picture || '',
    lastLoginAt: new Date().toISOString(),
    ...(seedRole ? { approved: true, role: seedRole, approvedBy: 'system', approvedAt: new Date().toISOString() } : {}),
  });
  const role = await getAdminRole(env, email);
  const approved = role !== ROLE_PENDING;

  const token = genToken();
  await Promise.all([
    env.BLUEPRINT_AUTH.put(
      `admin_session:${token}`,
      JSON.stringify({ email, name: payload.name || '', picture: payload.picture || '', ts: Date.now() }),
      { expirationTtl: ADMIN_SESSION_TTL_SECONDS }
    ),
    // Per-email index so revoking a teammate can end their live sessions
    // immediately instead of waiting out the cookie TTL.
    env.BLUEPRINT_AUTH.put(
      `adminsessidx:${encodeURIComponent(email)}:${token}`,
      '1',
      { expirationTtl: ADMIN_SESSION_TTL_SECONDS }
    ).catch(() => {}),
  ]);

  return withSecurityHeaders(new Response(JSON.stringify({ ok: true, email, name: payload.name || '', picture: payload.picture || '', approved, role, isSuper: isSuperAdmin(email), canDelete: role === ROLE_ADMIN || role === ROLE_MANAGEMENT }), {
    status: 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'set-cookie': `${ADMIN_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${ADMIN_SESSION_TTL_SECONDS}`,
    },
  }));
}

async function handleAdminMe(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  const role = await getAdminRole(env, sess.email);
  return json(200, {
    ok: true, email: sess.email, name: sess.name || '', picture: sess.picture || '',
    approved: role !== ROLE_PENDING,
    role,
    isSuper: isSuperAdmin(sess.email),
    canDelete: role === ROLE_ADMIN || role === ROLE_MANAGEMENT,
  });
}

// Delete every live admin session for an email, via the per-email index.
// `scan` also sweeps unindexed sessions (minted before the index existed),
// used once when a teammate is removed outright.
async function endAdminSessions(env, email, { scan = false } = {}) {
  try {
    const idx = await env.BLUEPRINT_AUTH.list({ prefix: `adminsessidx:${encodeURIComponent(email)}:`, limit: 100 });
    const toks = new Set(idx.keys.map((k) => k.name.slice(k.name.lastIndexOf(':') + 1)));
    if (scan) {
      const all = await env.BLUEPRINT_AUTH.list({ prefix: 'admin_session:', limit: 1000 });
      const vals = await Promise.all(all.keys.map((k) => env.BLUEPRINT_AUTH.get(k.name).then((v) => [k.name, v])));
      for (const [name, v] of vals) {
        try { if (JSON.parse(v).email === email) toks.add(name.slice('admin_session:'.length)); } catch { /* skip */ }
      }
    }
    await Promise.all([
      ...[...toks].map((t) => env.BLUEPRINT_AUTH.delete(`admin_session:${t}`).catch(() => {})),
      ...idx.keys.map((k) => env.BLUEPRINT_AUTH.delete(k.name).catch(() => {})),
    ]);
  } catch (_) { /* best-effort */ }
}

// ── User management (Admin only) ──────────────────────────────────────────
async function handleAdminListUsers(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!isSuperAdmin(sess.email)) return json(403, { ok: false, error: 'Admin only' });
  await seedAdminUsers(env);
  const list = await env.BLUEPRINT_AUTH.list({ prefix: 'adminuser:', limit: 500 });
  // Teammates removed from the company: purge their record and every session
  // the first time the list sees them (the record's presence is the marker,
  // and sign-in is refused before a record could be recreated).
  const removed = list.keys.filter((k) => isRemovedAdmin(k.name.slice('adminuser:'.length)));
  await Promise.all(removed.map(async (k) => {
    await endAdminSessions(env, k.name.slice('adminuser:'.length), { scan: true });
    await env.BLUEPRINT_AUTH.delete(k.name).catch(() => {});
  }));
  const keep = list.keys.filter((k) => !removed.includes(k));
  const users = (await Promise.all(keep.map((k) => env.BLUEPRINT_AUTH.get(k.name).then((v) => {
    try { return JSON.parse(v); } catch { return null; }
  })))).filter(Boolean);
  const rank = { [ROLE_ADMIN]: 0, [ROLE_MANAGEMENT]: 1, [ROLE_STAFF]: 2, [ROLE_PENDING]: 3 };
  for (const u of users) {
    u.isSuper = isSuperAdmin(u.email);
    u.role = roleFromRecord(u.email, u);
    u.approved = u.role !== ROLE_PENDING;
    // Seeded Management and the Admin are fixed and can't be changed.
    u.locked = u.isSuper || SEED_MANAGEMENT.includes(u.email);
  }
  users.sort((a, b) => (rank[a.role] - rank[b.role]) || a.email.localeCompare(b.email));
  return json(200, { ok: true, users });
}

async function handleAdminApproveUser(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!isSuperAdmin(sess.email)) return json(403, { ok: false, error: 'Admin only' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  let body;
  try { body = await request.json(); } catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  const email = (body.email || '').toString().trim().toLowerCase();
  if (!email.endsWith('@uncap.com')) return json(400, { ok: false, error: 'Only @uncap.com accounts' });
  if (isSuperAdmin(email)) return json(400, { ok: false, error: 'The Admin cannot be changed' });
  if (SEED_MANAGEMENT.includes(email)) return json(400, { ok: false, error: 'This teammate is permanently Management' });

  // Assign a role, or revoke (empty/pending role, or approved:false = revoke).
  const rawRole = (body.role || '').toString().trim().toLowerCase();
  const revoke = body.approved === false || rawRole === ROLE_PENDING || (!rawRole && body.approved !== true);
  if (!revoke && !ASSIGNABLE_ROLES.includes(rawRole)) {
    return json(400, { ok: false, error: 'Role must be management or staff' });
  }
  const patch = revoke
    ? { approved: false, role: '', approvedBy: sess.email, approvedAt: new Date().toISOString() }
    : { approved: true, role: rawRole, approvedBy: sess.email, approvedAt: new Date().toISOString() };
  const user = await upsertAdminUser(env, email, patch);
  user.role = roleFromRecord(email, user);
  if (revoke) {
    // End the teammate's live sessions right away; the cookie alone would
    // otherwise stay valid for up to 7 days.
    await endAdminSessions(env, email);
  }
  await logActivity(env, null, { type: revoke ? 'deleted' : 'created', entity: 'user', id: email, name: email, actor: sess.email, detail: revoke ? 'User access revoked' : `User approved as ${rawRole}` }, request);
  return json(200, { ok: true, user });
}

async function handleAdminLogout(request, env) {
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  const token = getCookie(request, ADMIN_COOKIE);
  if (/^[a-f0-9]{48}$/.test(token)) {
    const sess = await getAdminSession(request, env);
    await env.BLUEPRINT_AUTH.delete(`admin_session:${token}`).catch(() => {});
    if (sess && sess.email) {
      await env.BLUEPRINT_AUTH.delete(`adminsessidx:${encodeURIComponent(sess.email)}:${token}`).catch(() => {});
    }
  }
  return withSecurityHeaders(new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'set-cookie': `${ADMIN_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`,
    },
  }));
}

// List every blueprint (shipped registry + KV drafts) with its signature
// status. Signature status prefers the bpsigned:<id> rollup that
// handleSign maintains; older signatures that predate the rollup fall
// back to a prefix scan.
async function handleAdminBlueprints(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });

  // The company list (for owner links) is independent of the blueprint scan and
  // per-item enrichment below — start it now so it overlaps that work.
  const companiesPromise = listCompanies(env);

  const items = BLUEPRINT_REGISTRY.map((bp) => ({ ...bp, kind: 'live', signature: null }));

  // Once a draft has been promoted to a shipped (live) blueprint, its KV
  // draft record can linger. Suppress any draft that a live blueprint now
  // supersedes — matched by id or by normalized company name — so it stops
  // showing as a separate "draft" row.
  const liveIds = new Set(items.map((i) => i.id));
  const liveNames = new Set(items.map((i) => normalizeBlueprintId(i.name)));

  const draftList = { keys: await listAllKeys(env, 'bp:') };
  const draftRecs = await Promise.all(draftList.keys.map((k) => env.BLUEPRINT_AUTH.get(k.name)));
  for (const raw of draftRecs) {
    if (!raw) continue;
    try {
      const rec = JSON.parse(raw);
      if (liveIds.has(rec.id) || liveNames.has(normalizeBlueprintId(rec.name))) continue;
      items.push({
        id: rec.id, dir: '', name: rec.name, num: '', kind: 'draft', signature: null,
        website: rec.website || '', leadClient: rec.leadClient || '', address: rec.address || '',
        createdAt: rec.createdAt || '', createdBy: rec.createdBy || '',
        leadContact: rec.leadContact || null, associatedContacts: rec.associatedContacts || [],
        // Templated-content readiness so the admin list can distinguish a draft
        // that is live to the client ('ready') from one still hidden ('draft'),
        // and 'none' before any content has been generated.
        contentStatus: templateEntry(rec) ? (rec.ready ? 'ready' : 'draft')
          : (rec.content && rec.content.status ? rec.content.status : (rec.content ? 'draft' : 'none')),
        template: !!templateEntry(rec),
      });
    } catch { /* skip corrupt record */ }
  }

  // Creator display names, overlapping the per-item enrichment below.
  const creatorsPromise = adminNames(env, items.map((i) => i.createdBy));

  await Promise.all(items.map(async (i) => {
    // Registry pages and templated drafts that have gone live (contentStatus
    // 'ready') can both be signed, so load signatures for either. The meta
    // and the signature rollup are independent — fetch them together.
    const signable = i.kind === 'live' || i.contentStatus === 'ready';
    const [meta, rollup] = await Promise.all([
      getBpMeta(env, i.id),
      signable ? env.BLUEPRINT_AUTH.get(`bpsigned:${i.id}`) : Promise.resolve(null),
    ]);
    i.expiresAt = meta.expiresAt || '';
    i.disabled  = !!meta.disabled;
    // An explicit channel saved in bpmeta wins; otherwise fall back to the
    // registry default set on the shipped blueprints.
    i.channel   = meta.channel || i.channel || '';
    i.expired   = isBpExpired(meta);

    if (!signable) return;
    if (rollup) { try { i.signature = JSON.parse(rollup); return; } catch { /* fall through */ } }
    const list = await env.BLUEPRINT_AUTH.list({ prefix: `signature:${i.id}:`, limit: 10 });
    if (!list.keys.length) return;
    const recs = (await Promise.all(list.keys.slice(0, 5).map((k) => env.BLUEPRINT_AUTH.get(k.name))))
      .filter(Boolean)
      .map((v) => { try { return JSON.parse(v); } catch { return null; } })
      .filter(Boolean)
      .sort((a, b) => new Date(b.signedAt || 0) - new Date(a.signedAt || 0));
    i.signature = recs[0] || null;
  }));

  // Attach each blueprint's owning portal company so the admin can link to
  // the new /<companyId>/blueprint URL instead of the legacy path.
  const companies = await companiesPromise;
  const byBp = new Map(companies.filter((c) => c.blueprintId).map((c) => [c.blueprintId, c.id]));
  const nameOf = await creatorsPromise;
  for (const i of items) {
    i.companyId = byBp.get(i.id) || '';
    i.createdByName = nameOf.get((i.createdBy || '').toLowerCase()) || '';
  }

  // Blueprint numbers run in creation order. Registry pages carry a hardcoded
  // num; number the remaining blueprints (templated drafts) after the highest
  // one in use, oldest first, so a published draft reads as a first-class
  // blueprint (e.g. 015) instead of a blank "-".
  let maxNum = items.reduce((m, i) => Math.max(m, parseInt(i.num, 10) || 0), 0);
  items.filter((i) => !i.num)
    .sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0))
    .forEach((i) => { maxNum += 1; i.num = String(maxNum).padStart(3, '0'); });

  return json(200, { ok: true, blueprints: items });
}

// Save a new-blueprint request. Phase 1 records it as a draft in KV; the
// template generator that clones AnatomyWarehouse into a live page is the
// next phase and will consume these records.
async function handleAdminCreateBlueprint(request, env, ctx) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });

  let body;
  try { body = await request.json(); }
  catch { return json(400, { ok: false, error: 'Invalid JSON' }); }

  // Blueprints are created for portal companies only; the record supplies
  // name, website, address, and contacts, with role picks in the body.
  const portalCo = await getCompany(env, body.companyId);
  if (!portalCo) return json(400, { ok: false, error: 'Pick a company from the portal' });

  const name       = portalCo.name;
  const website    = ((body.website || portalCo.storeUrl || '')).toString().trim().slice(0, 300);
  const address    = ((body.address || portalCo.address || '')).toString().trim().slice(0, 300);
  const expiresAt  = (body.expiresAt   || '').toString().trim();
  const channel    = (body.channel     || '').toString().trim();
  const companyAttioId    = portalCo.attioCompanyId || '';
  const leadContact       = sanitizeContact(body.leadContact) || (portalCo.leadContact ? sanitizeContact(portalCo.leadContact) : null);
  const associatedContacts = (body.associatedContacts !== undefined
    ? sanitizeContacts(body.associatedContacts)
    : sanitizeContacts(portalCo.contacts)
  ).filter((c) => !leadContact || c.email !== leadContact.email);
  const leadClient = leadContact ? (leadContact.name || leadContact.email) : '';
  if (!leadContact) return json(400, { ok: false, error: 'The company needs a lead contact first' });
  if (expiresAt && !/^\d{4}-\d{2}-\d{2}$/.test(expiresAt)) {
    return json(400, { ok: false, error: 'Expiration must be a YYYY-MM-DD date' });
  }
  if (channel && !BP_CHANNELS.includes(channel)) return json(400, { ok: false, error: 'Invalid channel' });

  // Template-based blueprints share the company folder id, so the page, its
  // portal tab, and the sign flow all address the same id.
  const slug = normalizeBlueprintId(portalCo.id);
  if (BLUEPRINT_REGISTRY.some((b) => b.id === slug)) {
    return json(409, { ok: false, error: `A blueprint with the id "${slug}" already exists` });
  }
  const existing = await blueprintDraft(env, slug);
  if (existing) {
    if (portalCo.blueprintId && normalizeBlueprintId(portalCo.blueprintId) === slug) {
      return json(409, { ok: false, error: 'This company already has a blueprint' });
    }
    // A draft left over from an earlier attempt that never got linked to the
    // company: adopt it (moving a never-published one onto the Template)
    // instead of blocking every retry with a conflict.
    const live = existing.content && existing.content.status === 'ready';
    if (!templateEntry(existing) && !live) { existing.templateVersion = TEMPLATE_VERSION; existing.ready = false; }
    await writeDraft(env, slug, existing);
    portalCo.blueprintId = slug;
    await putCompany(env, portalCo);
    if (templateEntry(existing) && !existing.site && ctx && ctx.waitUntil) ctx.waitUntil(refreshBlueprintSite(env, slug, portalCo).catch(() => {}));
    await logActivity(env, null, { type: 'created', entity: 'blueprint', id: slug, name, actor: sess.email, detail: 'Blueprint draft relinked' }, request);
    return json(200, { ok: true, blueprint: existing });
  }

  const rec = {
    id: slug, name, website, leadClient, address,
    companyAttioId, companyId: portalCo.id, leadContact, associatedContacts,
    status: 'draft',
    templateVersion: TEMPLATE_VERSION,
    ready: false,
    createdAt: new Date().toISOString(),
    createdBy: sess.email,
  };
  await writeDraft(env, slug, rec);
  // Link it back so the customer's portal Blueprint tab flips to ready.
  try { portalCo.blueprintId = slug; await putCompany(env, portalCo); } catch (_) {}
  if (expiresAt || channel) {
    await env.BLUEPRINT_AUTH.put(`bpmeta:${slug}`, JSON.stringify({
      expiresAt, disabled: false, channel,
      updatedAt: rec.createdAt, updatedBy: sess.email,
    }));
  }
  // Client Lead + Associated Contacts become this blueprint's dynamic
  // allowlist — the only outside emails that can view it. No contacts
  // picked means no restriction, same as any blueprint today.
  const allowlistEmails = [
    ...(leadContact ? [leadContact.email] : []),
    ...associatedContacts.map((c) => c.email),
  ];
  if (allowlistEmails.length) {
    await env.BLUEPRINT_AUTH.put(`bpallow:${slug}`, JSON.stringify(allowlistEmails));
  }

  // Seed the new blueprint's Terms of Service from Anatomy Warehouse's —
  // the designated master template (edited via the same TOS button any
  // other blueprint uses). From here each copy is fully independent;
  // editing this new blueprint's TOS never touches the template or any
  // other blueprint. No-op if the template itself hasn't been set yet.
  const templateTos = await env.BLUEPRINT_AUTH.get(`bptos:${TOS_TEMPLATE_BLUEPRINT_ID}`);
  if (templateTos) await env.BLUEPRINT_AUTH.put(`bptos:${slug}`, templateTos);

  await logActivity(env, null, { type: 'created', entity: 'blueprint', id: slug, name, actor: sess.email, detail: 'Blueprint draft created' }, request);

  // Pull the Commerce/Content wireframe copy from the company website in the
  // background, so the admin opens the preview already in the client's words.
  // The page stays hidden from the client until an admin marks it ready.
  if (ctx && ctx.waitUntil) ctx.waitUntil(refreshBlueprintSite(env, slug, portalCo).catch(() => {}));

  return json(200, { ok: true, blueprint: rec });
}

async function refreshBlueprintSite(env, id, company) {
  let answers = {};
  if (company.discoveryHandle) {
    const disc = await getDiscoveryByHandle(env, company.discoveryHandle);
    if (disc) answers = (await getDiscoveryAnswers(env, disc.id)).answers || {};
  }
  const site = await buildBlueprintSite(env, { company, answers });
  const cur = await blueprintDraft(env, id);
  if (!cur) return null;
  cur.site = site;
  cur.siteAt = new Date().toISOString();
  await writeDraft(env, id, cur);
  return cur;
}

// POST /api/admin/blueprint/template { id, ready?, refresh? }: publish or hide
// a Template-based blueprint, or re-read the company website for its
// wireframe copy.
async function handleAdminBlueprintTemplate(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  let body;
  try { body = await request.json(); } catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  const id = normalizeBlueprintId(body.id);
  let draft = await blueprintDraft(env, id);
  if (!templateEntry(draft)) return json(404, { ok: false, error: 'Not a Template blueprint' });
  if (body.refresh) {
    const company = (draft.companyId && await getCompany(env, draft.companyId)) || await findCompanyByBlueprintId(env, id);
    if (!company) return json(400, { ok: false, error: 'No company linked' });
    draft = (await refreshBlueprintSite(env, id, company)) || draft;
  }
  if (typeof body.ready === 'boolean' && body.ready !== !!draft.ready) {
    draft.ready = body.ready;
    await writeDraft(env, id, draft);
    await logActivity(env, null, { type: 'status', entity: 'blueprint', id, name: draft.name || id, actor: sess.email, detail: body.ready ? 'Template blueprint published' : 'Template blueprint hidden' }, request);
  }
  return json(200, { ok: true, template: templateInfo(draft) });
}
const templateInfo = (d) => ({ version: parseInt(d.templateVersion, 10), ready: !!d.ready, siteAt: d.siteAt || '', hasSite: !!d.site });

// Sanitize the structured blueprint content an admin saves from the editor.
// Mirrors the generator's shape; clamps lengths and strips banned dashes.
function sanitizeBlueprintContent(raw) {
  const s = (v, max) => (v == null ? '' : v.toString()).replace(/\s+[—–]\s+/g, ', ').replace(/[—–]/g, '-').replace(/\s+/g, ' ').trim().slice(0, max || 400);
  const list = (arr, fn, max) => (Array.isArray(arr) ? arr.slice(0, max).map(fn) : []);
  const c = raw && typeof raw === 'object' ? raw : {};
  const inv = c.investment && typeof c.investment === 'object' ? c.investment : {};
  const tl = c.timeline && typeof c.timeline === 'object' ? c.timeline : {};
  return {
    status: c.status === 'ready' ? 'ready' : 'draft',
    headline: s(c.headline, 120),
    subhead: s(c.subhead, 200),
    summary: s(c.summary, 900),
    objectives: list(c.objectives, (o) => ({ title: s(o && o.title, 80), body: s(o && o.body, 300) }), 8).filter((o) => o.title || o.body),
    scope: list(c.scope, (o) => ({ title: s(o && o.title, 80), body: s(o && o.body, 300) }), 12).filter((o) => o.title || o.body),
    investment: {
      total: s(inv.total, 40),
      note: s(inv.note, 200),
      installments: list(inv.installments, (o) => ({ label: s(o && o.label, 60), amount: s(o && o.amount, 40) }), 8).filter((o) => o.label || o.amount),
    },
    timeline: {
      weeks: s(tl.weeks, 40),
      note: s(tl.note, 200),
      phases: list(tl.phases, (o) => ({ name: s(o && o.name, 60), weeks: s(o && o.weeks, 40), detail: s(o && o.detail, 300) }), 10).filter((o) => o.name || o.detail),
    },
    team: list(c.team, (o) => ({ name: s(o && o.name, 80), role: s(o && o.role, 120) }), 10).filter((o) => o.name || o.role),
    generatedAt: c.generatedAt || '',
    generatedBy: c.generatedBy || '',
  };
}

// Public-ish content read for the template renderer. Cookie-gated: an approved
// admin, or a portal session of the company that owns this blueprint. Accepts
// ?id=<blueprintId> (admin preview) or ?company=<companyId> (portal frame).
async function handleBlueprintContent(request, env) {
  const url = new URL(request.url);
  let id = normalizeBlueprintId(url.searchParams.get('id') || '');
  let company = null;
  const companyId = (url.searchParams.get('company') || '').toString();
  if (companyId) {
    company = await getCompany(env, companyId);
    if (company) id = normalizeBlueprintId(company.blueprintId || '');
  }
  if (!id) return json(404, { ok: false, error: 'Not found' });
  if (!company) company = await findCompanyByBlueprintId(env, id);

  // Authorize: approved admin (may preview any status), or the owning
  // company's portal session (ready content only).
  const admin = await getAdminSession(request, env);
  const isAdmin = !!(admin && await adminIsApproved(env, admin.email));
  let ok = isAdmin;
  if (!ok) {
    const fresh = await getFreshPortalSession(request, env);
    ok = !!(fresh && company && fresh.co.id === company.id);
  }
  if (!ok) return json(401, { ok: false, error: 'Not authorised' });

  // A shipped registry page has no KV draft but is always live (bespoke wins
  // in serving precedence) — let admins open it so the editor can say so
  // instead of erroring.
  const registryEntry = BLUEPRINT_REGISTRY.find((b) => b.id === id) || null;
  const draft = await blueprintDraft(env, id);
  if (!draft && !(registryEntry && isAdmin)) return json(404, { ok: false, error: 'Not found' });
  // Admins may open a not-yet-generated draft (content: null) so the editor
  // can render a Generate button. Customers get 404 until it's ready.
  if (draft && !draft.content && !isAdmin && !templateEntry(draft)) return json(404, { ok: false, error: 'No content yet' });
  if (draft && draft.content && draft.content.status !== 'ready' && !isAdmin) return json(404, { ok: false, error: 'Not ready' });

  return json(200, {
    ok: true,
    id,
    bespoke: !!registryEntry,
    template: templateEntry(draft) ? templateInfo(draft) : null,
    name: (company && company.name) || (draft && draft.name) || (registryEntry && registryEntry.name) || id,
    content: (draft && draft.content) || null,
    branding: company ? {
      hasLogo: !!company.hasLogo,
      logoUrl: company.hasLogo ? `/api/company/logo?id=${encodeURIComponent(company.id)}&t=${encodeURIComponent(company.updatedAt || '')}` : '',
      palette: company.palette || null,
      address: company.address || '',
      storeUrl: company.storeUrl || '',
    } : null,
  });
}

async function handleAdminSaveBlueprintContent(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  let body;
  try { body = await request.json(); } catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  const id = normalizeBlueprintId(body.id || '');
  let draft = await blueprintDraft(env, id);
  if (!draft) {
    // Shipped registry pages have no KV draft; create a stub so a save from
    // the editor never dead-ends (the bespoke page still wins at serve time).
    const entry = BLUEPRINT_REGISTRY.find((b) => b.id === id);
    if (!entry) return json(404, { ok: false, error: 'Blueprint draft not found' });
    draft = { id, name: entry.name, createdAt: new Date().toISOString(), createdBy: sess.email };
  }
  draft.content = sanitizeBlueprintContent(body.content);
  await writeDraft(env, id, draft);
  return json(200, { ok: true, content: draft.content });
}

async function handleAdminGenerateBlueprint(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  let body;
  try { body = await request.json(); } catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  const id = normalizeBlueprintId(body.id || '');
  const draft = await blueprintDraft(env, id);
  if (!draft) return json(404, { ok: false, error: 'Blueprint draft not found' });

  const company = await findCompanyByBlueprintId(env, id);
  let answers = {};
  if (company && company.discoveryHandle) {
    const disc = await getDiscoveryByHandle(env, company.discoveryHandle);
    if (disc) answers = (await getDiscoveryAnswers(env, disc.id)).answers || {};
  }
  const content = await buildBlueprintContent(env, { company, answers });
  // Regenerating keeps the draft unpublished; the admin re-reviews and marks ready.
  draft.content = sanitizeBlueprintContent({ ...content, status: 'draft', generatedAt: new Date().toISOString(), generatedBy: sess.email });
  await writeDraft(env, id, draft);
  return json(200, { ok: true, content: draft.content });
}

// Delete a blueprint DRAFT (super admin only). Shipped blueprints in
// BLUEPRINT_REGISTRY are static pages in the repo and can't be removed at
// runtime — only KV drafts are deletable here. Purges the draft record and
// all its KV side-data, and unlinks it from its portal company.
// Purge a discovery record + all its per-discovery side-data. Shared by the
// list-view delete and the company-profile artifact delete. Returns the parsed
// record (for handle/name), or {} if it was already gone.
async function purgeDiscoveryById(env, id) {
  const raw = await env.BLUEPRINT_AUTH.get(`discovery:${id}`);
  let rec = {};
  if (raw) { try { rec = JSON.parse(raw); } catch {} }
  const deletes = [
    env.BLUEPRINT_AUTH.delete(`discovery:${id}`),
    env.BLUEPRINT_AUTH.delete(`discans:${id}`),
    env.BLUEPRINT_AUTH.delete(`disclogo:${id}`),
    env.BLUEPRINT_AUTH.delete(`disctrans:${id}`),
  ];
  if (rec.handle) deletes.push(env.BLUEPRINT_AUTH.delete(`dischandle:${rec.handle}`));
  const subs = await env.BLUEPRINT_AUTH.list({ prefix: `discsub:${id}:`, limit: 100 }).catch(() => null);
  if (subs) for (const k of subs.keys) deletes.push(env.BLUEPRINT_AUTH.delete(k.name));
  await Promise.all(deletes.map((p) => p.catch(() => {})));
  return rec;
}

// Purge a templated blueprint draft + all its per-blueprint side-data. Shared by
// the list-view delete and the company-profile artifact delete. Returns the
// parsed record, or {} if already gone. Does NOT guard the registry — callers
// decide whether a shipped page may be purged.
async function purgeBlueprintDraft(env, id) {
  const raw = await env.BLUEPRINT_AUTH.get(`bp:${id}`);
  let rec = {};
  if (raw) { try { rec = JSON.parse(raw); } catch {} }
  await env.BLUEPRINT_AUTH.delete(`bp:${id}`).catch(() => {});
  for (const k of [`bpmeta:${id}`, `bpallow:${id}`, `bptos:${id}`, `bpsigned:${id}`]) {
    await env.BLUEPRINT_AUTH.delete(k).catch(() => {});
  }
  for (const prefix of [`signature:${id}:`, `access:${id}:`]) {
    const list = await env.BLUEPRINT_AUTH.list({ prefix, limit: 1000 });
    await Promise.all(list.keys.map((k) => env.BLUEPRINT_AUTH.delete(k.name).catch(() => {})));
  }
  return rec;
}

async function handleAdminDeleteBlueprint(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!(await adminCanDelete(env, sess.email))) return json(403, { ok: false, error: 'Only Admin or Management can delete blueprints.' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  let body;
  try { body = await request.json(); } catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  const id = normalizeBlueprintId(body.id);

  if (BLUEPRINT_REGISTRY.some((b) => b.id === id)) {
    return json(400, { ok: false, error: 'Shipped blueprints are static pages and must be removed from the repo, not here.' });
  }
  const raw = await env.BLUEPRINT_AUTH.get(`bp:${id}`);
  if (!raw) return json(404, { ok: false, error: 'Blueprint draft not found' });
  let rec = {};
  try { rec = JSON.parse(raw); } catch {}

  await purgeBlueprintDraft(env, id);
  // Unlink from any portal company that pointed at it.
  const owner = await findCompanyByBlueprintId(env, id);
  if (owner) { owner.blueprintId = ''; await putCompany(env, owner).catch(() => {}); }

  await logActivity(env, null, { type: 'deleted', entity: 'blueprint', id, name: rec.name || id, actor: sess.email, detail: 'Blueprint draft deleted' }, request);
  return json(200, { ok: true });
}

// POST /api/admin/company/artifact-delete { id, what } — remove one artifact
// (estimate | discovery | blueprint) from a company: delete its record(s) and
// clear the company's link so the pipeline stage + portal tabs reflect reality.
// Shipped (registry) blueprints are only unlinked, never purged.
async function handleAdminCompanyArtifactDelete(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!(await adminCanDelete(env, sess.email))) return json(403, { ok: false, error: 'Only Admin or Management can delete.' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  let body;
  try { body = await request.json(); } catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  const co = await getCompany(env, (body.id || '').toString().trim().toLowerCase());
  if (!co) return json(404, { ok: false, error: 'Company not found' });
  const what = (body.what || '').toString();

  if (what === 'estimate') {
    await env.BLUEPRINT_AUTH.delete(`estimate:${co.id}`).catch(() => {});
    co.hasEstimate = false; co.estimateReady = false;
    await logActivity(env, null, { type: 'deleted', entity: 'company', id: co.id, name: co.name, actor: sess.email, detail: 'Estimate deleted' }, request);
  } else if (what === 'discovery') {
    if (co.discoveryHandle) {
      const discId = (await env.BLUEPRINT_AUTH.get(`dischandle:${co.discoveryHandle}`)) || co.discoveryHandle;
      await purgeDiscoveryById(env, discId).catch(() => {});
    }
    co.discoveryHandle = '';
    await logActivity(env, null, { type: 'deleted', entity: 'company', id: co.id, name: co.name, actor: sess.email, detail: 'Discovery deleted' }, request);
  } else if (what === 'blueprint') {
    if (co.blueprintId) {
      const clean = normalizeBlueprintId(co.blueprintId);
      // Shipped/registry pages live in the repo — only unlink; purge real drafts.
      if (!BLUEPRINT_REGISTRY.some((b) => b.id === clean)) await purgeBlueprintDraft(env, clean).catch(() => {});
    }
    co.blueprintId = '';
    await logActivity(env, null, { type: 'deleted', entity: 'company', id: co.id, name: co.name, actor: sess.email, detail: 'Blueprint removed' }, request);
  } else {
    return json(400, { ok: false, error: 'Unknown artifact' });
  }
  await putCompany(env, co);
  return json(200, { ok: true, company: co });
}

// Cookie-authenticated variant of the access log for the admin app.
async function handleAdminAccessLog(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  const blueprintId = normalizeBlueprintId(new URL(request.url).searchParams.get('bp'));
  const events = await listBlueprintEvents(env, blueprintId);
  return json(200, { ok: true, blueprintId, events });
}

// Mint a blueprint preview session from the admin cookie so the team can
// open any blueprint without the email gate. admin:true means the session
// writes no signature records and fires no notifications — previews stay
// out of the audit trail, matching the old passcode behaviour.
async function handleAdminBpToken(request, env, ctx) {
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  let body;
  try { body = await request.json(); }
  catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  const blueprintId = normalizeBlueprintId(body.blueprintId);

  // The blueprint page reads this to render its "Valid through" date from the
  // expiration an admin set in the app, and the intro card's client lead +
  // company address from the company record. The reads are independent —
  // fetch them together. Bespoke registry ids equal the company folder id,
  // so the memoized getCompany covers the common case; the list scan only
  // runs when a legacy draft id differs from the company id.
  const [bpMeta, sess, coDirect, draft] = await Promise.all([
    getBpMeta(env, blueprintId),
    getApprovedAdmin(request, env),
    getCompany(env, blueprintId),
    blueprintDraft(env, blueprintId),
  ]);
  const preview = blueprintId === TEMPLATE_PREVIEW_ID && !!sess;
  const bpCo = preview ? null : (coDirect || await findCompanyByBlueprintId(env, blueprintId));
  // Template pages render their number, dates, and website-sourced wireframe
  // copy from here.
  const blueprint = preview
    ? { num: '000', createdAt: new Date().toISOString(), site: TEMPLATE_DEMO_SITE }
    : (templateEntry(draft) ? { num: padCompanyNo(bpCo && bpCo.no) || '000', createdAt: draft.createdAt || '', site: draft.site || null } : null);
  const company = preview ? TEMPLATE_DEMO_COMPANY : bpCo ? {
    name: bpCo.name || '',
    address: bpCo.address || '',
    // Client lead from the GO profile; name or title missing on the lead
    // record falls back to the same person in the contacts list.
    lead: bpCo.leadContact ? (() => {
      const l = bpCo.leadContact;
      const c = (bpCo.contacts || []).find((x) => x && x.email && x.email === l.email) || {};
      return { name: l.name || c.name || '', title: l.title || c.title || '', email: l.email || '' };
    })() : null,
    // Profile branding, so a page's wireframes can wear the client's logo
    // and colors straight from the company record.
    palette: sanitizePalette(bpCo.palette),
    logoUrl: bpCo.hasLogo ? `/api/company/logo?id=${encodeURIComponent(bpCo.id)}&t=${encodeURIComponent(bpCo.updatedAt || '')}` : '',
  } : null;
  const expiresAt = (bpMeta && bpMeta.expiresAt) || '';
  if (sess) {
    const token = genToken();
    await env.BLUEPRINT_AUTH.put(
      `session:${token}`,
      JSON.stringify({ email: sess.email, admin: true, selfTest: true, blueprintId, ip: clientIp(request), userAgent: clientUa(request), ts: Date.now() }),
      { expirationTtl: SESSION_TTL_SECONDS }
    );
    return json(200, { ok: true, token, expiresAt, company, blueprint });
  }
  // Signed-in portal customers pass their own company's blueprint gate
  // silently — the gate already calls this endpoint on load. The session is
  // re-validated against the company's current contacts, and a disabled
  // blueprint mints no client tokens.
  const fresh = await getFreshPortalSession(request, env);
  if (fresh) {
    const { sess: portal, co } = fresh;
    if (co.blueprintId === blueprintId && !(bpMeta && bpMeta.disabled) && (!templateEntry(draft) || draft.ready)) {
      const token = genToken();
      await env.BLUEPRINT_AUTH.put(
        `session:${token}`,
        JSON.stringify({ email: portal.email, name: portal.name || '', portal: true, blueprintId, ip: clientIp(request), userAgent: clientUa(request), ts: Date.now() }),
        { expirationTtl: SESSION_TTL_SECONDS }
      );
      const note = announceBlueprintView(env, { bpId: blueprintId, email: portal.email, name: portal.name || '', co, expiresAt })
        .catch((err) => console.error('slack view', err && err.message));
      if (ctx && ctx.waitUntil) ctx.waitUntil(note);
      return json(200, { ok: true, token, expiresAt, company, blueprint });
    }
  }
  return json(401, { ok: false, error: 'Not signed in' });
}

// ----------------------------------------------------------------------------
// Attio pickers (Add company, contact pickers). They answer from Go's own
// copy of Attio (worker/attio-sync.js, refreshed by the cron and in the
// background), so nothing here waits on Attio. The API token stays in the
// Cloudflare dashboard and never reaches the browser.
// ----------------------------------------------------------------------------
async function attioPick(request, env, ctx, pick) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  try {
    return json(200, { ok: true, ...pick(await attioMirror(env, ctx), new URL(request.url).searchParams) });
  } catch (err) {
    return json(502, { ok: false, error: err.message });
  }
}

// Name or domain, so typing "acme.com" finds the company too.
function handleAdminAttioSearchCompanies(request, env, ctx) {
  return attioPick(request, env, ctx, (m, p) => ({
    companies: findCompanies(m, (p.get('q') || '').slice(0, 200), 12)
      .map((c) => ({ attioId: c.id, name: c.name, domain: c.domain, address: c.address })),
  }));
}

function handleAdminAttioSearchPeople(request, env, ctx) {
  return attioPick(request, env, ctx, (m, p) => ({
    people: findPeople(m, (p.get('q') || '').slice(0, 200), 25).filter((x) => x.email)
      .map((x) => ({ attioId: x.id, name: x.name, email: x.email })),
  }));
}

// ── Incentives (Attio + Tremendous calls live in worker/incentives.js) ─────
// KV: incentive:<newest-first ts>:<id> is one record per send, read by the
// Incentives page; incsent:<blueprint>:<type>:<receiver> marks a reward that
// went out so the same one can't be paid twice.
async function blueprintIsSigned(env, id) {
  if (await env.BLUEPRINT_AUTH.get(`bpsigned:${id}`)) return true;
  const list = await env.BLUEPRINT_AUTH.list({ prefix: `signature:${id}:`, limit: 1 });
  return list.keys.length > 0;
}

// Every incentive is a chat: incchat:<attio person id> holds the contact,
// and its KV metadata (name, phone, last line, time) lets the list render
// from one list() call. Messages themselves live in Quo, never in KV.
// Owner reward types (Custom Reward) are sent and seen only by these two.
const INCENTIVE_PRIVATE_VIEWERS = [SUPER_ADMIN_EMAIL, 'mj@uncap.com'];
const seesPrivateIncentives = (email) => INCENTIVE_PRIVATE_VIEWERS.includes((email || '').toLowerCase());
const incentiveTypesFor = (email) => Object.fromEntries(Object.entries(INCENTIVE_TYPES).filter(([, t]) => !t.owner || seesPrivateIncentives(email)));
const chatKey = (id) => `incchat:${id}`;
const ATTIO_ID_RE = /^[0-9a-f-]{36}$/i;

// Every reward record as [{ key, rec }], newest first. The open chat polls
// every 6s, so the read is shared per isolate for 30s; every write below
// drops it.
let _incMemo = null;
const dropIncentiveMemo = () => { _incMemo = null; };
function incentiveRecords(env) {
  if (_incMemo && Date.now() - _incMemo.at < 30000) return _incMemo.p;
  const p = env.BLUEPRINT_AUTH.list({ prefix: 'incentive:', limit: 1000 }).then(async (list) => {
    const recs = await Promise.all(list.keys.map((k) => env.BLUEPRINT_AUTH.get(k.name, 'json')));
    return list.keys.map((k, i) => ({ key: k.name, rec: recs[i] }));
  });
  _incMemo = { at: Date.now(), p };
  p.catch(dropIncentiveMemo);
  return p;
}

// Incentive records this viewer may see, newest first.
async function listIncentives(env, email) {
  const recs = (await incentiveRecords(env)).map((x) => x.rec);
  const all = seesPrivateIncentives(email);
  return recs.filter((r) => r && (all || !r.private));
}

// Gate shared by every chat endpoint: signed in, Admin or Management, and
// (for writes) same origin.
async function incentiveSession(request, env, write) {
  const sess = await getAdminSession(request, env);
  if (!sess) return { error: json(401, { ok: false, error: 'Not signed in' }) };
  if (write && !sameOrigin(request)) return { error: json(403, { ok: false, error: 'Bad origin' }) };
  if (!(await adminCanDelete(env, sess.email))) return { error: json(403, { ok: false, error: 'Only Admin or Management can use incentives.' }) };
  return { sess };
}

async function saveChat(env, chat, last) {
  // A chat never keeps the partner's email (rewards tie to name + mobile only).
  if (chat.contact) delete chat.contact.email;
  const meta = { name: chat.contact.name.slice(0, 80), company: (chat.contact.company || '').slice(0, 60), phone: chat.contact.phone, at: last ? last.at : chat.updatedAt, last: last ? last.text.slice(0, 90) : (chat.lastText || ''), out: last ? !!last.out : true };
  chat.updatedAt = meta.at;
  chat.lastText = meta.last;
  await env.BLUEPRINT_AUTH.put(chatKey(chat.id), JSON.stringify(chat), { metadata: meta });
}

async function handleAdminIncentives(request, env) {
  // Admin + Management only: rows carry live redemption links and phones.
  const g = await incentiveSession(request, env, false);
  if (g.error) return g.error;
  const { sess } = g;
  const [incentives, chatList] = await Promise.all([
    listIncentives(env, sess.email),
    env.BLUEPRINT_AUTH.list({ prefix: 'incchat:', limit: 1000 }),
  ]);
  const chats = chatList.keys.map((k) => ({ id: k.name.slice(8), ...(k.metadata || {}) }))
    .sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
  return json(200, { ok: true, chats, incentives, types: incentiveTypesFor(sess.email), config: incentivesConfig(env) });
}

// Any Attio person, not one list.
async function handleAdminIncentiveContacts(request, env, ctx) {
  const g = await incentiveSession(request, env, false);
  if (g.error) return g.error;
  try {
    return json(200, { ok: true, contacts: await searchContacts(env, new URL(request.url).searchParams.get('q'), ctx) });
  } catch (err) {
    return json(502, { ok: false, error: err.message });
  }
}

// The Attio Leads list, for Referral Lead rewards.
async function handleAdminIncentiveLeads(request, env, ctx) {
  const g = await incentiveSession(request, env, false);
  if (g.error) return g.error;
  try {
    return json(200, { ok: true, leads: await loadLeads(env, ctx) });
  } catch (err) {
    return json(502, { ok: false, error: err.message });
  }
}

// Saves a mobile number onto the Attio person, so Attio stays the source of
// truth, and onto an open chat with them.
async function handleAdminIncentivePhone(request, env, ctx) {
  const g = await incentiveSession(request, env, true);
  if (g.error) return g.error;
  let body;
  try { body = await request.json(); } catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  const id = (body.contactId || '').toString();
  const phone = normalizePhone(body.phone);
  if (!ATTIO_ID_RE.test(id)) return json(400, { ok: false, error: 'Bad contact' });
  if (!phone) return json(400, { ok: false, error: 'Enter a mobile number, e.g. (312) 555-0123 or +44 7700 900123.' });
  try {
    const contact = await addContactPhone(env, id, phone, ctx);
    const chat = await env.BLUEPRINT_AUTH.get(chatKey(id), 'json');
    if (chat) { chat.contact = { ...chat.contact, phone }; await saveChat(env, chat); }
    return json(200, { ok: true, contact });
  } catch (err) {
    return json(502, { ok: false, error: err.message });
  }
}

// Opens (or reopens) the chat with an Attio contact who has a phone.
async function handleAdminIncentiveOpenChat(request, env, ctx) {
  const g = await incentiveSession(request, env, true);
  if (g.error) return g.error;
  let body;
  try { body = await request.json(); } catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  const id = (body.contactId || '').toString();
  if (!ATTIO_ID_RE.test(id)) return json(400, { ok: false, error: 'Bad contact' });
  let contact;
  try { contact = await getContact(env, id, ctx); } catch (err) { return json(502, { ok: false, error: err.message }); }
  if (!contact.phone) return json(400, { ok: false, error: `${contact.name} has no phone number in Attio yet.`, needsPhone: true, contact });
  const chat = (await env.BLUEPRINT_AUTH.get(chatKey(id), 'json')) || { id, createdBy: g.sess.email, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  chat.contact = contact;
  await saveChat(env, chat);
  return json(200, { ok: true, chat });
}

// One chat: the contact, the Quo thread and the rewards sent in it. Links of
// rewards this viewer may not see are masked in the thread too.
async function handleAdminIncentiveChat(request, env, ctx) {
  const g = await incentiveSession(request, env, false);
  if (g.error) return g.error;
  const id = new URL(request.url).searchParams.get('id') || '';
  if (!ATTIO_ID_RE.test(id)) return json(400, { ok: false, error: 'Bad chat' });
  const chat = await env.BLUEPRINT_AUTH.get(chatKey(id), 'json');
  if (!chat) return json(404, { ok: false, error: 'Chat not found' });
  // Chats opened before company names were kept pick theirs up once.
  if (chat.contact.company === undefined) {
    const fresh = await getContact(env, id, ctx).catch(() => null);
    if (fresh) { chat.contact = { ...fresh, phone: chat.contact.phone || fresh.phone }; await saveChat(env, chat); }
  }
  const [all, messages] = await Promise.all([
    listIncentives(env, SUPER_ADMIN_EMAIL),
    quoThread(env, chat.contact.phone).catch((err) => ({ error: err.message })),
  ]);
  const mine = all.filter((r) => r.chatId === id || (r.receiver && r.receiver.id === id));
  const seesAll = seesPrivateIncentives(g.sess.email);
  const rewards = mine.filter((r) => seesAll || !r.private);
  if (messages.error) return json(200, { ok: true, chat, rewards, messages: [], error: messages.error });
  const hidden = mine.filter((r) => r.private && r.link).map((r) => r.link);
  const masked = messages.map((m) => (hidden.some((l) => m.text.includes(l)) ? { ...m, text: 'Private reward' } : m));
  // Keep the list's preview (seen by everyone) current with replies that
  // arrived in Quo.
  const last = masked[masked.length - 1];
  if (last && last.at && last.at !== chat.updatedAt) await saveChat(env, chat, last);
  return json(200, { ok: true, chat, rewards, messages: seesAll ? messages : masked });
}

// Admin-only: drops a chat with its reward records and their pay-once locks
// (e.g. a test). Texts stay in Quo and rewards stay live in Tremendous.
async function handleAdminIncentiveDeleteChat(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  if (!isSuperAdmin(sess.email)) return json(403, { ok: false, error: 'Admin only.' });
  let body;
  try { body = await request.json(); } catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  const id = (body.id || '').toString();
  if (!ATTIO_ID_RE.test(id)) return json(400, { ok: false, error: 'Bad chat' });
  dropIncentiveMemo();
  const del = [chatKey(id)];
  for (const { key, rec: r } of await incentiveRecords(env)) {
    if (!r || (r.chatId || (r.receiver && r.receiver.id)) !== id) continue;
    del.push(key);
    if (r.blueprintId || r.leadId) del.push(`incsent:${r.blueprintId || r.leadId}:${r.type}:${id}`);
  }
  await Promise.all(del.map((k) => env.BLUEPRINT_AUTH.delete(k)));
  dropIncentiveMemo();
  return json(200, { ok: true });
}

// Attio tells Go when a person, company or Leads entry changes; the change is
// applied to Go's copy (attio-sync.js) after answering. Signed with the
// secret Attio gave when Go registered the webhook: hex HMAC-SHA256 of the
// raw body in the Attio-Signature header.
async function handleAttioWebhook(request, env, ctx) {
  const [raw, secret] = await Promise.all([request.text(), attioWebhookSecret(env)]);
  const sig = request.headers.get('Attio-Signature') || request.headers.get('X-Attio-Signature') || '';
  if (!secret || !sig) return json(401, { ok: false });
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(raw)));
  const hex = [...mac].map((b) => b.toString(16).padStart(2, '0')).join('');
  if (!timingSafeEqual(hex, sig.trim().toLowerCase())) return json(401, { ok: false });
  let body;
  try { body = JSON.parse(raw); } catch { return json(400, { ok: false }); }
  ctx.waitUntil(applyAttioEvents(env, body.events).catch((err) => console.error('attio webhook', err.message)));
  return json(200, { ok: true });
}

// ── Reply notifications ──
// Quo calls this when a text arrives on our line (webhook set up in Quo with
// ?token=<QUO_WEBHOOK_TOKEN>). A reply from a contact we have a chat with
// refreshes that chat's preview and leaves a notification for the team:
// incnote:<newest-first ts>:<id> (note in metadata), kept 30 days. Each teammate's last-read
// time is incnoteseen:<email>.
const NOTE_TTL = 30 * 24 * 3600;
async function handleQuoWebhook(request, env) {
  const token = new URL(request.url).searchParams.get('token') || '';
  if (!env.QUO_WEBHOOK_TOKEN || !timingSafeEqual(token, env.QUO_WEBHOOK_TOKEN)) return json(401, { ok: false });
  let ev;
  try { ev = await request.json(); } catch { return json(400, { ok: false }); }
  const m = (ev && ev.data && ev.data.object) || {};
  if (ev.type !== 'message.received' || m.direction === 'outgoing') return json(200, { ok: true });
  const from = normalizePhone(m.from);
  if (!from) return json(200, { ok: true });
  const list = await env.BLUEPRINT_AUTH.list({ prefix: 'incchat:', limit: 1000 });
  const hit = list.keys.find((k) => k.metadata && normalizePhone(k.metadata.phone) === from);
  if (!hit) return json(200, { ok: true });
  const chat = await env.BLUEPRINT_AUTH.get(hit.name, 'json');
  if (!chat) return json(200, { ok: true });
  const text = String(m.text || m.body || m.content || (Array.isArray(m.media) && m.media.length ? 'Sent a photo' : '')).slice(0, 300);
  const at = m.createdAt || new Date().toISOString();
  const ts = Date.parse(at) || Date.now();
  const id = (m.id || genRandSlug()).toString().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
  await Promise.all([
    saveChat(env, chat, { text, at, out: false }),
    // The note lives in the key's metadata, so the bell reads every note
    // with one list() call.
    env.BLUEPRINT_AUTH.put(`incnote:${(9_999_999_999_999 - ts).toString(36).padStart(10, '0')}:${id}`, '1',
      { expirationTtl: NOTE_TTL, metadata: { id, chatId: chat.id, name: chat.contact.name.slice(0, 80), company: (chat.contact.company || '').slice(0, 60), text: text.slice(0, 240), at } }),
  ]);
  return json(200, { ok: true });
}

async function handleAdminNotifications(request, env) {
  const g = await incentiveSession(request, env, false);
  if (g.error) return g.error;
  const [list, seen] = await Promise.all([
    env.BLUEPRINT_AUTH.list({ prefix: 'incnote:', limit: 40 }),
    env.BLUEPRINT_AUTH.get(`incnoteseen:${g.sess.email.toLowerCase()}`),
  ]);
  const notes = list.keys.map((k) => k.metadata).filter(Boolean);
  const seenAt = seen || '';
  return json(200, { ok: true, notes, seenAt, unread: notes.filter((n) => n.at > seenAt).length });
}

async function handleAdminNotificationsSeen(request, env) {
  const g = await incentiveSession(request, env, true);
  if (g.error) return g.error;
  await env.BLUEPRINT_AUTH.put(`incnoteseen:${g.sess.email.toLowerCase()}`, new Date().toISOString());
  return json(200, { ok: true });
}

async function handleAdminIncentiveMessage(request, env) {
  const g = await incentiveSession(request, env, true);
  if (g.error) return g.error;
  let body;
  try { body = await request.json(); } catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  const id = (body.id || '').toString();
  const text = (body.text || '').toString().trim().slice(0, 1600);
  if (!ATTIO_ID_RE.test(id) || !text) return json(400, { ok: false, error: 'Type a message.' });
  const chat = await env.BLUEPRINT_AUTH.get(chatKey(id), 'json');
  if (!chat) return json(404, { ok: false, error: 'Chat not found' });
  try {
    const msg = await quoSend(env, chat.contact.phone, text);
    const sent = { ...msg, text: msg.text || text, out: true, at: msg.at || new Date().toISOString() };
    await saveChat(env, chat, sent);
    return json(200, { ok: true, message: sent });
  } catch (err) {
    return json(502, { ok: false, error: err.message });
  }
}

// Admin-only: checks the Tremendous key and lists campaign and funding
// source ids, so setup is a copy-paste.
async function handleAdminIncentiveSetup(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!isSuperAdmin(sess.email)) return json(403, { ok: false, error: 'Admin only.' });
  const fail = (err) => ({ error: err.message });
  const [tremendous, quoLines] = await Promise.all([
    env.TREMENDOUS_API_KEY ? tremendousSetup(env).catch(fail) : { error: 'Add TREMENDOUS_API_KEY in the Cloudflare dashboard.' },
    env.QUO_API_KEY ? quoNumbers(env).catch(fail) : { error: 'Add QUO_API_KEY in the Cloudflare dashboard.' },
  ]);
  return json(200, { ok: true, tremendous, quo: quoLines, config: incentivesConfig(env) });
}

// Every gift card on the Tremendous account, ours or sent from its dashboard.
// Private viewers only (it includes Custom Rewards). Rows Go sent are joined
// to their record by reward id for the type and blueprint or lead.
async function handleAdminTremendousHistory(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!seesPrivateIncentives(sess.email)) return json(403, { ok: false, error: 'Only Denis and Michael can see the full Tremendous history.' });
  if (!env.TREMENDOUS_API_KEY) return json(400, { ok: false, error: 'Add TREMENDOUS_API_KEY in the Cloudflare dashboard.' });
  try {
    const [rewards, ours] = await Promise.all([tremendousRewards(env), listIncentives(env, sess.email)]);
    const byReward = new Map(ours.filter((r) => r.rewardId).map((r) => [r.rewardId, r]));
    for (const r of rewards) {
      const g = byReward.get(r.id);
      r.go = g ? { label: g.label, ref: g.blueprintName || g.leadName || '', chatId: g.chatId || '' } : null;
      if (!r.link && g && g.link) r.link = g.link;
    }
    return json(200, { ok: true, rewards, sandbox: env.TREMENDOUS_SANDBOX === '1' });
  } catch (err) {
    return json(502, { ok: false, error: err.message });
  }
}

// Redemption links for up to 20 rewards the history had none for (dashboard
// sends). Five at a time to stay under Tremendous' rate limit; nothing stored.
async function handleAdminTremendousLinks(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  if (!seesPrivateIncentives(sess.email)) return json(403, { ok: false, error: 'Only Denis and Michael can see the full Tremendous history.' });
  const body = await request.json().catch(() => ({}));
  const ids = [...new Set((Array.isArray(body.ids) ? body.ids : []).map(String).filter((id) => /^[\w-]{1,64}$/.test(id)))].slice(0, 20);
  const links = {}, errors = {};
  for (let i = 0; i < ids.length; i += 5) {
    await Promise.all(ids.slice(i, i + 5).map(async (id) => {
      try { links[id] = await tremendousRewardLink(env, id) || ''; if (!links[id]) errors[id] = 'No link yet'; }
      catch (err) { errors[id] = err.message; }
    }));
  }
  return json(200, { ok: true, links, errors });
}

// Admin-only: drop a history row (e.g. a test reward canceled in Tremendous)
// and free its blueprint + type + receiver slot. It never cancels the reward
// itself; that happens in the Tremendous dashboard.
async function handleAdminRemoveIncentive(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  if (!isSuperAdmin(sess.email)) return json(403, { ok: false, error: 'Admin only.' });
  const found = await findIncentive(request, env);
  if (found.error) return found.error;
  const { key, rec } = found;
  await Promise.all([
    env.BLUEPRINT_AUTH.delete(key),
    rec && rec.receiver ? env.BLUEPRINT_AUTH.delete(`incsent:${rec.blueprintId || rec.leadId}:${rec.type || rec.tier}:${rec.receiver.id}`) : null,
  ]);
  dropIncentiveMemo();
  return json(200, { ok: true });
}

// Cancels a reward but keeps it, and its chat, on record. Go marks it
// cancelled only once Tremendous reports it cancelled (so a link that can
// still be redeemed is never freed), then frees its pay-once slot so a new
// reward can go out in the same chat.
async function handleAdminIncentiveCancel(request, env, ctx) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  if (!(await adminCanDelete(env, sess.email))) return json(403, { ok: false, error: 'Only Admin or Management can cancel rewards.' });
  const found = await findIncentive(request, env);
  if (found.error) return found.error;
  const { key, rec } = found;
  if (!rec || !rec.rewardId) return json(400, { ok: false, error: 'This incentive has no Tremendous reward.' });
  if (rec.private && !seesPrivateIncentives(sess.email)) return json(404, { ok: false, error: 'Not found' });
  if (rec.status === 'CANCELED') return json(200, { ok: true, incentive: rec });
  let res;
  try { res = await tremendousCancel(env, rec.rewardId, rec.orderId); } catch (err) { return json(502, { ok: false, error: `Tremendous: ${err.message}` }); }
  if (!res.canceled) {
    return json(409, { ok: false, needsDashboard: true, error: `Tremendous hasn't cancelled reward ${rec.rewardId} yet (${res.note}). Cancel it in the Tremendous dashboard, then press Cancel reward again.` });
  }
  rec.status = 'CANCELED';
  rec.canceledAt = new Date().toISOString();
  rec.canceledBy = sess.email;
  await Promise.all([
    env.BLUEPRINT_AUTH.put(key, JSON.stringify(rec)),
    rec.receiver && (rec.blueprintId || rec.leadId) ? env.BLUEPRINT_AUTH.delete(`incsent:${rec.blueprintId || rec.leadId}:${rec.type || rec.tier}:${rec.receiver.id}`) : null,
  ]);
  dropIncentiveMemo();
  if (!rec.private) await logActivity(env, ctx, { type: 'incentive', entity: rec.blueprintId ? 'blueprint' : 'incentive', id: rec.blueprintId || rec.chatId, name: rec.blueprintName || rec.receiver.name, actor: sess.email, detail: `Cancelled the $${Number(rec.amount).toLocaleString('en-US')} ${rec.label} reward to ${rec.receiver.name}` }, request);
  return json(200, { ok: true, incentive: rec });
}

// The incentive record named by { id } in the request body.
async function findIncentive(request, env) {
  let body;
  try { body = await request.json(); } catch { return { error: json(400, { ok: false, error: 'Invalid JSON' }) }; }
  const id = (body.id || '').toString();
  if (!/^inc_[a-z0-9_]+$/i.test(id)) return { error: json(400, { ok: false, error: 'Bad id' }) };
  dropIncentiveMemo(); // about to change one: read it fresh
  const hit = (await incentiveRecords(env)).find((x) => x.key.endsWith(':' + id));
  if (!hit) return { error: json(404, { ok: false, error: 'Not found' }) };
  return hit;
}

// Fetches a reward's redeem link that wasn't ready at send time (e.g. the
// order waited for approval in Tremendous) and keeps it on the record.
async function handleAdminIncentiveLink(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  if (!(await adminCanDelete(env, sess.email))) return json(403, { ok: false, error: 'Only Admin or Management can open reward links.' });
  const found = await findIncentive(request, env);
  if (found.error) return found.error;
  const { key, rec } = found;
  if (!rec || !rec.rewardId) return json(400, { ok: false, error: 'This incentive has no Tremendous reward.' });
  if (rec.private && !seesPrivateIncentives(sess.email)) return json(404, { ok: false, error: 'Not found' });
  try {
    rec.link = await tremendousRewardLink(env, rec.rewardId);
  } catch (err) {
    return json(502, { ok: false, error: err.message });
  }
  if (!rec.link) return json(502, { ok: false, error: 'Tremendous has no link for this reward yet.' });
  await env.BLUEPRINT_AUTH.put(key, JSON.stringify(rec));
  dropIncentiveMemo();
  return json(200, { ok: true, link: rec.link });
}

// Drops a reward into a chat: Tremendous makes a LINK reward, then Quo texts
// the message with the link in place of {link}. Signed types need a signed
// blueprint (and pay once per blueprint + type + contact); the Admin's
// General Referral takes a typed amount and stays private.
async function handleAdminIncentiveReward(request, env, ctx) {
  const g = await incentiveSession(request, env, true);
  if (g.error) return g.error;
  const { sess } = g;
  const cfg = incentivesConfig(env);
  if (!cfg.ready) return json(503, { ok: false, error: `Incentives aren't set up yet: add ${cfg.missing.join(', ')} in the Cloudflare dashboard.` });

  let body;
  try { body = await request.json(); } catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  const chatId = (body.chatId || '').toString();
  const type = (body.type || '').toString();
  const kind = Object.prototype.hasOwnProperty.call(INCENTIVE_TYPES, type) ? INCENTIVE_TYPES[type] : null;
  if (!ATTIO_ID_RE.test(chatId) || !kind) return json(400, { ok: false, error: 'Pick a reward.' });
  if (kind.owner && !seesPrivateIncentives(sess.email)) return json(403, { ok: false, error: `${kind.label} isn't available to you.` });
  const amount = Math.round(Number(body.amount) || 0);
  if (kind.amounts ? !kind.amounts.includes(amount) : kind.custom ? !(amount >= 1 && amount <= kind.max) : amount !== kind.amount) {
    return json(400, { ok: false, error: kind.custom ? `Enter an amount from $1 to $${kind.max.toLocaleString('en-US')}.` : 'Pick one of the listed amounts.' });
  }
  const chat = await env.BLUEPRINT_AUTH.get(chatKey(chatId), 'json');
  if (!chat) return json(404, { ok: false, error: 'Chat not found' });
  const receiver = chat.contact;

  let blueprintId = '', bpName = '';
  if (kind.signed) {
    blueprintId = normalizeBlueprintId((body.blueprintId || '').toString());
    if (!blueprintId) return json(400, { ok: false, error: `${kind.label} needs the signed blueprint it's for.` });
    const [known, signed, name] = await Promise.all([
      BLUEPRINT_REGISTRY.some((b) => b.id === blueprintId) || env.BLUEPRINT_AUTH.get(`bp:${blueprintId}`),
      blueprintIsSigned(env, blueprintId),
      bpDisplayName(env, blueprintId),
    ]);
    if (!known) return json(404, { ok: false, error: 'Blueprint not found.' });
    if (!signed) return json(400, { ok: false, error: `${kind.label} needs a signed blueprint, and ${name} isn't signed yet.` });
    bpName = name;
  }
  let lead = null;
  if (kind.lead) {
    const leadId = (body.leadId || '').toString();
    try { lead = (await loadLeads(env, ctx)).find((l) => l.id === leadId) || null; } catch (err) { return json(502, { ok: false, error: err.message }); }
    if (!lead) return json(400, { ok: false, error: `${kind.label} needs the lead it's for, from the Attio Leads list.` });
  }
  const label = kind.label;
  const forName = bpName || (lead && lead.name) || '';

  // Claim the blueprint/lead + type + contact slot before paying, so a
  // double click or a second teammate can't send the same reward twice.
  const ref = blueprintId || (lead && lead.id) || '';
  const lockKey = ref ? `incsent:${ref}:${type}:${receiver.id}` : '';
  if (lockKey && (await env.BLUEPRINT_AUTH.get(lockKey))) {
    return json(409, { ok: false, error: `${receiver.name} already received the ${label} reward for ${forName}.` });
  }
  const ts = Date.now();
  const id = `inc_${ts.toString(36)}_${genRandSlug()}`;
  if (lockKey) await env.BLUEPRINT_AUTH.put(lockKey, id);

  const rec = {
    id, chatId, blueprintId, blueprintName: bpName, type, label, amount,
    ...(lead ? { leadId: lead.id, leadName: lead.name } : {}),
    receiver: { id: receiver.id, name: receiver.name, phone: receiver.phone },
    sentBy: sess.email, sentAt: new Date(ts).toISOString(), sandbox: cfg.sandbox,
    ...(kind.owner ? { private: true } : {}),
  };
  try {
    Object.assign(rec, await sendTremendousReward(env, { id, amount, receiver }));
    rec.status = rec.status || 'SENT';
  } catch (err) {
    // Tremendous said no: nothing was ordered, so free the slot and keep no
    // record. A dropped connection may still have placed the order, so that
    // case is recorded and stays locked.
    if (err.refused) {
      if (lockKey) await env.BLUEPRINT_AUTH.delete(lockKey);
      return json(502, { ok: false, error: err.message });
    }
    rec.status = 'FAILED';
    rec.error = err.message;
  }
  // Text the link. No link yet (order waiting for approval) means nothing is
  // texted; the chat offers Get link to send it later.
  if (rec.link) {
    const tpl = (body.text || '').toString().slice(0, 1400);
    const text = tpl.includes('{link}') ? tpl.split('{link}').join(rec.link) : `${tpl ? tpl + ' ' : ''}${rec.link}`;
    try {
      const msg = await quoSend(env, receiver.phone, text);
      rec.texted = true;
      await saveChat(env, chat, { ...msg, text: kind.owner ? 'Private reward' : (msg.text || text), out: true, at: msg.at || new Date().toISOString() });
    } catch (err) {
      rec.textError = err.message;
    }
  }
  await env.BLUEPRINT_AUTH.put(`incentive:${(9_999_999_999_999 - ts).toString(36).padStart(10, '0')}:${id}`, JSON.stringify(rec));
  dropIncentiveMemo();
  if (!kind.owner) {
    await logActivity(env, ctx, { type: 'incentive', entity: blueprintId ? 'blueprint' : 'incentive', id: blueprintId || chatId, name: bpName || receiver.name, actor: sess.email, detail: `$${amount.toLocaleString('en-US')} ${label} reward to ${receiver.name}${lead ? ' for ' + lead.name : ''}${rec.status === 'FAILED' ? ' (failed)' : ''}` }, request);
  }
  return rec.status === 'FAILED'
    ? json(502, { ok: false, error: rec.error, incentive: rec })
    : json(200, { ok: true, incentive: rec });
}

// Everyone Attio associates with a company, for the new-discovery modal:
// pick the company, get its people back with name/email/title so the admin
// only assigns roles instead of searching each person by hand.
function handleAdminAttioCompanyPeople(request, env, ctx) {
  const companyId = (new URL(request.url).searchParams.get('companyId') || '').trim().slice(0, 100);
  if (!companyId) return json(400, { ok: false, error: 'Missing companyId' });
  return attioPick(request, env, ctx, (m) => ({
    people: m.people.filter((x) => x.companyId === companyId && x.email).slice(0, 25)
      .map((x) => ({ attioId: x.id, name: x.name, email: x.email, title: x.title })),
  }));
}

async function handleAdminListDiscoveries(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });

  // The discovery scan and the company list are independent — run them
  // concurrently instead of one after the other.
  // discovery:<inverted-ts>:<rand> — the inverted timestamp makes a plain
  // prefix scan return newest-first.
  const [discoveries, companies] = await Promise.all([
    (async () => {
      const list = await env.BLUEPRINT_AUTH.list({ prefix: 'discovery:', limit: 200 });
      return (await Promise.all(list.keys.map(async (k) => {
        const raw = await env.BLUEPRINT_AUTH.get(k.name);
        if (!raw) return null;
        try {
          const id = k.name.slice('discovery:'.length);
          const rec = JSON.parse(raw);
          // Backfill a handle for discoveries created before the experience
          // shipped, so their View/Transcript links work. Expiration was
          // removed from discoveries entirely; purge it from old records the
          // same lazy way.
          const dirty = ('expiresAt' in rec);
          if (dirty) delete rec.expiresAt;
          if (!rec.handle) {
            rec.handle = await uniqueDiscoveryHandle(env, discoveryHandleFromWebsite(rec.website, rec.company));
            await env.BLUEPRINT_AUTH.put(k.name, JSON.stringify(rec)).catch(() => {});
            await env.BLUEPRINT_AUTH.put(`dischandle:${rec.handle}`, id).catch(() => {});
          } else if (dirty) {
            await env.BLUEPRINT_AUTH.put(k.name, JSON.stringify(rec)).catch(() => {});
          }
          return { id, ...rec };
        } catch { return null; }
      }))).filter(Boolean);
    })(),
    listCompanies(env),
  ]);

  // Attach each discovery's owning portal company so the admin links to the
  // new /<companyId>/discovery URL instead of the legacy /discovery/<handle>.
  const byHandle = new Map(companies.filter((c) => c.discoveryHandle).map((c) => [c.discoveryHandle, c.id]));
  for (const d of discoveries) d.companyId = d.companyId || byHandle.get(d.handle) || '';

  return json(200, { ok: true, discoveries });
}

// Cross-entity recent-activity feed for the dashboard home page. Merges the
// append-only activity: log with a backfill of 'created' events (from
// existing draft/discovery createdAt) and 'signed' events (from bpsigned
// rollups), so the feed is populated from history even though lifecycle
// logging only began when this shipped. A backfilled event is suppressed
// when a real logged event already covers the same entity, so the two never
// double-count.
async function handleAdminActivity(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });

  const logged = await readActivity(env, 300);

  // Entities already covered by a real logged created/signed event.
  const have = new Set(
    logged.filter((e) => e.type === 'created' || e.type === 'signed')
          .map((e) => `${e.type}:${e.entity}:${e.id}`)
  );
  const events = [...logged];

  const [bpList, discList, signedList] = await Promise.all([
    env.BLUEPRINT_AUTH.list({ prefix: 'bp:', limit: 300 }),
    env.BLUEPRINT_AUTH.list({ prefix: 'discovery:', limit: 300 }),
    env.BLUEPRINT_AUTH.list({ prefix: 'bpsigned:', limit: 300 }),
  ]);

  // Draft summaries (KV metadata) carry name/created; only older drafts are read.
  const bpRecs = await Promise.all(bpList.keys.map((k) => (k.metadata
    ? draftFromMeta(k.name.slice(3), k.metadata)
    : env.BLUEPRINT_AUTH.get(k.name, 'json').catch(() => null))));
  for (const r of bpRecs) {
    if (!r) continue;
    try {
      if (r.createdAt && !have.has(`created:blueprint:${r.id}`)) {
        events.push({ ts: r.createdAt, type: 'created', entity: 'blueprint', id: r.id, name: r.name || r.id, actor: r.createdBy || '', detail: 'Blueprint draft created' });
      }
    } catch {}
  }

  const discRecs = await Promise.all(discList.keys.map((k) => env.BLUEPRINT_AUTH.get(k.name).then((v) => [k.name.slice('discovery:'.length), v])));
  for (const [id, raw] of discRecs) {
    if (!raw) continue;
    try {
      const r = JSON.parse(raw);
      if (r.createdAt && !have.has(`created:discovery:${id}`)) {
        events.push({ ts: r.createdAt, type: 'created', entity: 'discovery', id, name: r.company || id, actor: r.createdBy || '', detail: 'Discovery created' });
      }
    } catch {}
  }

  const signedRecs = await Promise.all(signedList.keys.map((k) => env.BLUEPRINT_AUTH.get(k.name).then((v) => [k.name.slice('bpsigned:'.length), v])));
  for (const [id, raw] of signedRecs) {
    if (!raw) continue;
    try {
      const r = JSON.parse(raw);
      if (r.signedAt && !have.has(`signed:blueprint:${id}`)) {
        const reg = BLUEPRINT_REGISTRY.find((b) => b.id === id);
        events.push({ ts: r.signedAt, type: 'signed', entity: 'blueprint', id, name: (reg && reg.name) || r.blueprintId || id, actor: r.email || r.name || '', detail: r.name ? `${r.name}${r.title ? ', ' + r.title : ''}` : '' });
      }
    } catch {}
  }

  events.sort((a, b) => new Date(b.ts || 0) - new Date(a.ts || 0));
  return json(200, { ok: true, events: events.slice(0, 300) });
}

// Insert a document-stated SKU count into a profile's search-placeholder
// swap ("Search SKUs," → "Search 48,000 SKUs,"). No-op on swaps whose
// value already carries a count.
function patchSkuCount(swaps, skuCount) {
  if (!skuCount) return swaps;
  return swaps.map(([f, t]) => (
    f === STOCK_SEARCH_TOKEN && typeof t === 'string' && t.startsWith('Search SKUs,')
      ? [f, t.replace(/^Search SKUs,/, `Search ${skuCount} SKUs,`)]
      : [f, t]
  ));
}

// Client logo + palette validation for discovery creation. The logo is a
// base64 image stored under its own KV key and served back by
// handleDiscoveryLogo; the palette is a pair of hex colors the experience
// swaps into the wireframe scenes.
const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/svg+xml'];
function sanitizeLogo(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const ct = (raw.type || '').toString().toLowerCase();
  const data = (raw.data || '').toString();
  if (!LOGO_TYPES.includes(ct)) return null;
  if (!data || data.length > 2_000_000 || !/^[A-Za-z0-9+/=]+$/.test(data)) return null;
  return { ct, data };
}
function sanitizePalette(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const hex = (s) => (/^#[0-9a-fA-F]{6}$/.test((s || '').toString()) ? (s || '').toString().toUpperCase() : '');
  const prime = hex(raw.prime);
  const accent = hex(raw.accent);
  return prime && accent ? { prime, accent } : null;
}

// Public logo fetch, addressed by handle like /api/discovery/meta. SVGs are
// locked down with a no-script CSP so a crafted file can't run anything
// when opened directly.
async function handleDiscoveryLogo(request, env) {
  const url = new URL(request.url);
  const disc = await getDiscoveryByHandle(env, url.searchParams.get('handle'));
  if (!disc || disc.demo || !disc.hasLogo) return new Response('Not found', { status: 404 });
  const raw = await env.BLUEPRINT_AUTH.get(`disclogo:${disc.id}`);
  if (!raw) return new Response('Not found', { status: 404 });
  let logo;
  try { logo = JSON.parse(raw); } catch { return new Response('Not found', { status: 404 }); }
  let bytes;
  try { bytes = b64ToBytes(logo.data); } catch { return new Response('Not found', { status: 404 }); }
  return new Response(bytes, {
    headers: {
      'content-type': logo.ct,
      'cache-control': 'public, max-age=3600',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'",
    },
  });
}

// Analyze an uploaded RFP/requirements document with Claude and write the
// extracted answers into the discovery, without overwriting anything a
// human already typed. Runs synchronously; the modal shows an analyzing
// state while it waits.
// ── Discovery live transcription (Deepgram) ───────────────────────────────
// The rep captures the meeting tab's audio in the browser and streams it
// straight to Deepgram with a short-lived key minted here; the worker never
// touches the audio. DEEPGRAM_API_KEY (secret, needs keys:write) and optional
// DEEPGRAM_PROJECT_ID live in the Cloudflare dashboard like the other vendors.

// POST /api/admin/discovery/transcribe-token — mint a browser key (2h TTL).
async function handleAdminDiscoveryTranscribeToken(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  const apiKey = (env.DEEPGRAM_API_KEY || '').toString().trim();
  if (!apiKey) return json(400, { ok: false, error: 'Live transcription is not configured: set DEEPGRAM_API_KEY in the Cloudflare dashboard.' });

  let projectId = (env.DEEPGRAM_PROJECT_ID || '').toString().trim();
  if (!projectId) {
    projectId = (await env.BLUEPRINT_AUTH.get('deepgram:project')) || '';
    if (!projectId) {
      const pr = await fetch('https://api.deepgram.com/v1/projects', {
        headers: { 'authorization': `Token ${apiKey}`, 'accept': 'application/json' },
      });
      if (!pr.ok) return json(502, { ok: false, error: `Deepgram rejected the API key (${pr.status}).` });
      const pd = await pr.json().catch(() => ({}));
      projectId = (pd.projects && pd.projects[0] && pd.projects[0].project_id) || '';
      if (!projectId) return json(502, { ok: false, error: 'No Deepgram project found for this API key.' });
      await env.BLUEPRINT_AUTH.put('deepgram:project', projectId);
    }
  }

  const ttl = 7200;
  const kr = await fetch(`https://api.deepgram.com/v1/projects/${projectId}/keys`, {
    method: 'POST',
    headers: { 'authorization': `Token ${apiKey}`, 'content-type': 'application/json', 'accept': 'application/json' },
    body: JSON.stringify({ comment: `discovery-live ${sess.email}`, scopes: ['usage:write'], time_to_live_in_seconds: ttl }),
  });
  if (!kr.ok) {
    const t = await kr.text().catch(() => '');
    return json(502, { ok: false, error: `Could not mint a transcription key (Deepgram ${kr.status}: ${t.slice(0, 120)}).` });
  }
  const kd = await kr.json().catch(() => ({}));
  if (!kd.key) return json(502, { ok: false, error: 'Deepgram returned no key.' });
  return json(200, { ok: true, key: kd.key, expiresAt: Date.now() + ttl * 1000 });
}

// POST /api/admin/discovery/transcript-fill — map the call transcript onto
// still-empty questions (never overwrites a human answer) and persist the raw
// transcript to disctrans:<id> so a reloaded page can resume the call.
async function handleAdminDiscoveryTranscriptFill(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  let body;
  try { body = await request.json(); } catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  const disc = await getDiscoveryByHandle(env, body.handle);
  if (!disc) return json(404, { ok: false, error: 'Discovery not found' });
  const transcript = (body.transcript || '').toString().slice(0, 200_000);
  if (disc.demo) return json(200, { ok: true, filled: 0, demo: true });

  await env.BLUEPRINT_AUTH.put(`disctrans:${disc.id}`, JSON.stringify({ text: transcript, updatedAt: new Date().toISOString() }));
  // fill:false persists the transcript only (used when capture stops) — the
  // AI mapping pass runs on the automatic sweep and per-field requests.
  if (body.fill === false) return json(200, { ok: true, filled: 0, saved: true });

  // Optional per-field mode: fill exactly one question, and — because the
  // admin explicitly asked for THIS field — replace whatever it held. The
  // never-overwrite rule below still governs the global sweep (no qid).
  const qid = (body.qid || '').toString().slice(0, 80);
  if (qid && !QUESTION_CATALOG.some((q) => q.id === qid)) {
    return json(400, { ok: false, error: 'Unknown question id' });
  }

  let extracted;
  try {
    extracted = await prefillAnswersFromTranscript(env, transcript, qid ? [qid] : undefined);
  } catch (err) {
    return json(err.status || 502, { ok: false, error: err.message });
  }
  const clean = sanitizeAnswers(extracted.answers);
  const cur = await getDiscoveryAnswers(env, disc.id);
  const hasValue = (v) => (Array.isArray(v) ? v.length > 0 : (v || '').toString().trim() !== '');
  let merged, filled;
  if (qid) {
    merged = { ...(cur.answers || {}) };
    if (hasValue(clean[qid])) { merged[qid] = clean[qid]; filled = 1; } else { filled = 0; }
  } else {
    merged = { ...clean };
    for (const [k, v] of Object.entries(cur.answers || {})) {
      if (hasValue(v)) merged[k] = v; // never overwrite a human answer
    }
    filled = Object.keys(clean).filter((k) => !hasValue((cur.answers || {})[k]) && hasValue(clean[k])).length;
  }
  await env.BLUEPRINT_AUTH.put(`discans:${disc.id}`, JSON.stringify({
    answers: merged,
    activeStepIdx: cur.activeStepIdx || 0,
    unlockedIdx: 9,
    status: cur.status || 'new',
    updatedAt: new Date().toISOString(),
    updatedBy: sess.email,
  }));
  // The sweep runs every ~75s during a call: log only sweeps that filled something.
  if (filled) await logActivity(env, null, { type: 'disc-update', entity: 'discovery', id: disc.id, name: disc.company || disc.id, actor: sess.email, detail: `Filled ${filled} answers from the live call transcript` }, request);
  return json(200, { ok: true, filled, answers: merged });
}

// GET /api/admin/discovery/transcript?handle= — the saved call transcript.
async function handleAdminDiscoveryGetTranscript(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  const disc = await getDiscoveryByHandle(env, new URL(request.url).searchParams.get('handle'));
  if (!disc) return json(404, { ok: false, error: 'Discovery not found' });
  const raw = disc.demo ? null : await env.BLUEPRINT_AUTH.get(`disctrans:${disc.id}`);
  if (!raw) return json(200, { ok: true, text: '', updatedAt: '' });
  try { const rec = JSON.parse(raw); return json(200, { ok: true, text: rec.text || '', updatedAt: rec.updatedAt || '' }); }
  catch { return json(200, { ok: true, text: '', updatedAt: '' }); }
}

async function handleAdminDiscoveryPrefill(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });

  let body;
  try { body = await request.json(); }
  catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  const id = (body.id || '').toString().slice(0, 120);
  if (!id) return json(400, { ok: false, error: 'Missing discovery id' });
  const rawRec = await env.BLUEPRINT_AUTH.get(`discovery:${id}`);
  if (!rawRec) return json(404, { ok: false, error: 'Discovery not found' });
  let rec = {};
  try { rec = JSON.parse(rawRec); } catch {}

  // The document can arrive inline ({doc}) or reference a file already
  // uploaded on the portal company ({companyId, fid}) — e.g. its RFP.
  let doc = body.doc || null;
  if (!doc && body.companyId && body.fid) {
    const co = await getCompany(env, body.companyId);
    const meta = co && (co.files || []).find((f) => f.fid === body.fid);
    const stored = meta ? await env.BLUEPRINT_AUTH.get(`cofile:${co.id}:${meta.fid}`) : null;
    if (!stored) return json(404, { ok: false, error: 'Company file not found' });
    try {
      const parsed = JSON.parse(stored);
      doc = { type: parsed.ct, name: parsed.name, data: parsed.data };
    } catch { return json(500, { ok: false, error: 'Company file is unreadable' }); }
  }

  let extracted;
  try {
    extracted = await prefillAnswersFromDoc(env, doc || {});
  } catch (err) {
    return json(err.status || 502, { ok: false, error: err.message });
  }

  // Wireframe search bars never show an invented SKU count: only a count
  // the document explicitly stated gets patched into the profile's
  // search-placeholder swap ("Search SKUs," → "Search 48,000 SKUs,").
  if (extracted.skuCount) {
    try {
      const freshRaw = await env.BLUEPRINT_AUTH.get(`discovery:${id}`);
      const fresh = freshRaw ? JSON.parse(freshRaw) : null;
      if (fresh && fresh.profile && Array.isArray(fresh.profile.swaps)) {
        fresh.profile.swaps = patchSkuCount(fresh.profile.swaps, extracted.skuCount);
        // Remember the count so the background AI profile upgrade, if it
        // lands after this, re-applies the patch instead of clobbering it.
        fresh.skuCount = extracted.skuCount;
        await env.BLUEPRINT_AUTH.put(`discovery:${id}`, JSON.stringify(fresh));
        rec = fresh;
      }
    } catch (_) { /* count patch is best-effort */ }
  }

  const clean = sanitizeAnswers(extracted.answers);
  const cur = await getDiscoveryAnswers(env, id);
  const hasValue = (v) => (Array.isArray(v) ? v.length > 0 : (v || '').toString().trim() !== '');
  const merged = { ...clean };
  for (const [k, v] of Object.entries(cur.answers || {})) {
    if (hasValue(v)) merged[k] = v; // never overwrite a human answer
  }
  await env.BLUEPRINT_AUTH.put(`discans:${id}`, JSON.stringify({
    answers: merged,
    activeStepIdx: cur.activeStepIdx || 0,
    unlockedIdx: 9,
    status: cur.status || 'new',
    updatedAt: new Date().toISOString(),
    updatedBy: sess.email,
  }));
  const docName = ((body.doc && body.doc.name) || 'document').toString().slice(0, 80);
  await logActivity(env, null, { type: 'disc-update', entity: 'discovery', id, name: rec.company || id, actor: sess.email, detail: `Pre-filled ${Object.keys(clean).length} answers from ${docName}` }, request);
  return json(200, { ok: true, filled: Object.keys(clean).length });
}

// Permanently removes a discovery: the record, its public handle, the
// saved answers, and any submission snapshots. The /discovery/uncap/
// training demo never lives in KV, so it can't be deleted here.
async function handleAdminDeleteDiscovery(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!(await adminCanDelete(env, sess.email))) return json(403, { ok: false, error: 'Only Admin or Management can delete discoveries.' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });

  let body;
  try { body = await request.json(); }
  catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  const id = (body.id || '').toString().slice(0, 120);
  if (!id) return json(400, { ok: false, error: 'Missing discovery id' });

  const raw = await env.BLUEPRINT_AUTH.get(`discovery:${id}`);
  if (!raw) return json(404, { ok: false, error: 'Discovery not found' });
  const rec = await purgeDiscoveryById(env, id);

  // Unlink from any portal company that pointed at it, so its Discovery tab +
  // pipeline stage stop counting a deleted discovery.
  if (rec.handle) {
    const owner = await findCompanyByDiscoveryHandle(env, rec.handle);
    if (owner) { owner.discoveryHandle = ''; await putCompany(env, owner).catch(() => {}); }
  }

  await logActivity(env, null, { type: 'deleted', entity: 'discovery', id, name: rec.company || id, actor: sess.email, detail: 'Discovery deleted' }, request);
  return json(200, { ok: true });
}

async function handleAdminCreateDiscovery(request, env, ctx) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });

  let body;
  try { body = await request.json(); }
  catch { return json(400, { ok: false, error: 'Invalid JSON' }); }

  // Discoveries are created for portal companies only: the company record
  // (imported from Attio, then owned in the admin) supplies name, store
  // url, address, palette, and logo. The body still carries the contact
  // roles picked in the modal and may override website/address/palette.
  const portalCo = await getCompany(env, body.companyId);
  if (!portalCo) return json(400, { ok: false, error: 'Pick a company from the portal' });

  const company = portalCo.name;
  const address = ((body.address || portalCo.address || '')).toString().trim().slice(0, 300);
  const website = ((body.website || portalCo.storeUrl || '')).toString().trim().slice(0, 300);
  const companyAttioId = portalCo.attioCompanyId || '';
  const leadContact       = sanitizeContact(body.leadContact) || (portalCo.leadContact ? sanitizeContact(portalCo.leadContact) : null);
  const associatedContacts = (body.associatedContacts !== undefined
    ? sanitizeContacts(body.associatedContacts)
    : sanitizeContacts(portalCo.contacts)
  ).filter((c) => !leadContact || c.email !== leadContact.email);
  const client = leadContact ? (leadContact.name || leadContact.email) : '';
  const palette = sanitizePalette(body.palette) || sanitizePalette(portalCo.palette);
  let logo = sanitizeLogo(body.logo);
  if (!logo && portalCo.hasLogo) {
    try {
      const raw = await env.BLUEPRINT_AUTH.get(`cologo:${portalCo.id}`);
      if (raw) { const parsed = JSON.parse(raw); logo = { ct: parsed.ct, data: parsed.data }; }
    } catch (_) { /* logo stays absent */ }
  }
  if (!leadContact) return json(400, { ok: false, error: 'The company needs a lead contact first' });

  // Personalize the wireframe scenes: scrape the client's site once and
  // build the swap profile now, so the experience is branded from the
  // first open. Never let a slow or dead site block creation.
  let profile = null;
  try { profile = await buildDiscoveryProfile({ website, company, address }); } catch (_) {}

  const ts = Date.now();
  const id = `${(9_999_999_999_999 - ts).toString(36).padStart(10, '0')}:${genRandSlug()}`;
  // Public URL handle derived from the client's website domain, e.g.
  // https://www.maplewoodfab.com → "maplewoodfab". Unique across discoveries.
  const handle = await uniqueDiscoveryHandle(env, discoveryHandleFromWebsite(website, company));
  const rec = {
    company, client, address, website, handle,
    companyAttioId, companyId: portalCo.id, leadContact, associatedContacts, profile,
    palette, hasLogo: !!logo,
    status: 'new',
    createdAt: new Date(ts).toISOString(),
    createdBy: sess.email,
  };
  await env.BLUEPRINT_AUTH.put(`discovery:${id}`, JSON.stringify(rec));
  await env.BLUEPRINT_AUTH.put(`dischandle:${handle}`, id);
  if (logo) await env.BLUEPRINT_AUTH.put(`disclogo:${id}`, JSON.stringify(logo)).catch(() => {});
  // Link it back so the customer's portal Discovery tab lights up.
  try { portalCo.discoveryHandle = handle; await putCompany(env, portalCo); } catch (_) {}
  await logActivity(env, null, { type: 'created', entity: 'discovery', id, name: company, actor: sess.email, detail: 'Discovery created' }, request);

  // Upgrade the wireframe profile with Claude-written content in the
  // background, so creation stays fast. The deterministic profile above is
  // the fallback and stays in place if the model call fails or the
  // ANTHROPIC_API_KEY secret isn't configured.
  if (env.ANTHROPIC_API_KEY && ctx && ctx.waitUntil) {
    ctx.waitUntil((async () => {
      try {
        const aiProfile = await buildDiscoveryProfileWithAI(env, { website, company, address });
        const raw = await env.BLUEPRINT_AUTH.get(`discovery:${id}`);
        if (!raw) return;
        const cur = JSON.parse(raw);
        // A concurrent document pre-fill may have recorded an exact SKU
        // count; carry it into the upgraded profile.
        if (cur.skuCount && Array.isArray(aiProfile.swaps)) {
          aiProfile.swaps = patchSkuCount(aiProfile.swaps, cur.skuCount);
        }
        cur.profile = aiProfile;
        await env.BLUEPRINT_AUTH.put(`discovery:${id}`, JSON.stringify(cur));
      } catch (_) { /* deterministic profile stays */ }
    })());
  }

  return json(200, { ok: true, discovery: { id, ...rec } });
}

// ── Discovery experience: handle, gate, autosave, submit ─────────────────
// The public discovery URL is /discovery/<handle>/, where <handle> is a
// clean slug of the client's website domain. Answers persist server-side so
// a half-finished session resumes anywhere; the same URL is filled by an
// admin (auto-authed via the admin cookie) on the call and later opened by
// the client with an email passcode to edit/complete their own entries.

// ── Training demo instance (/discovery/uncap/) ───────────────────────────
// A fixed, always-filled discovery the team trains on. Reads return the full
// example set below; saves/submits are no-ops so it can never be polluted.
// IMPORTANT: when questions or fields are added anywhere, add their example
// answers HERE (and only here) so this demo stays fully populated.
const DEMO_DISCOVERY_HANDLE = 'uncap';
const DEMO_DISCOVERY = {
  id: 'demo-uncap', handle: 'uncap', company: 'Harlow Industrial Supply (Demo)',
  client: 'Uncap Team', website: 'uncap.com', status: 'complete',
  leadContact: { name: 'Uncap Team', email: 'denis@uncap.com' }, associatedContacts: [],
};
const DEMO_ANSWERS = {
  // 1 · Client
  'q-name': 'Harlow Industrial Supply',
  'q-what': 'Industrial MRO distribution — abrasives, fasteners, safety, power tools, and cutting tools. We sell to fabricators, contractors, and plant-maintenance teams across the Midwest.',
  'q-rev': '$50–250M',
  'q-stake': 'Karen Ruiz (VP Ecommerce, decision maker), Tom Beckett (Director of IT), Priya Shah (Product Data Manager), and Dana Whitfield (Inside Sales Lead).',
  'q-owner': 'Karen Ruiz, VP Ecommerce',
  'q-why': 'We lost two national accounts last quarter to competitors with self-serve portals, and our ERP contract renews in nine months — we want commerce sorted before then.',
  'q-success': '30% of revenue online within 12 months, 500+ active buyer accounts self-serving, and a 20% drop in order-entry calls.',
  'q-channels': ['Sales reps', 'Phone / email', 'EDI'],
  // 2 · Architecture
  'q-platform': 'Adobe Commerce (Magento) · Magento Open Source',
  'q-breaking': 'Magento 2 is on an unsupported version, integrations are held together with nightly CSV jobs, and inventory is always a day stale.',
  'q-erp': 'Epicor · Prophet 21 / P21',
  'q-pim': 'Akeneo',
  'q-pim-skus': '48,000',
  'q-pim-products': '12,500',
  'q-pim-categories': '240',
  'q-pim-filters': '36',
  'q-pim-attributes': '410',
  'q-b2b-contract': 'Yes',
  'q-b2b-pricegroups': '14',
  'q-b2b-collections': 'Yes',
  'q-b2b-qtyrules': ['Tier Pricing', 'Min QTY', 'Increments'],
  'q-paygateway': 'Authorize.net for cards, ACH through the bank',
  'q-payoptions': ['Credit Cards', 'ACH', 'Net Terms', 'PO Orders'],
  'q-crm': 'HubSpot',
  'q-crm-quotes': 'Reps build quotes in the ERP and email PDFs; approvals happen over the phone and nothing links back to the site.',
  'q-wms': 'Körber (HighJump)',
  'q-ims': 'Tracked in the ERP',
  'q-oms': 'ERP order entry',
  'q-fulfilsys': 'ShipStation',
  'q-locations': '8',
  'q-integrations': 'A middleware vendor syncs P21 to Magento nightly; EDI runs through SPS Commerce; payments via a legacy gateway.',
  'q-edi': 'Yes',
  'q-maintains': 'A single contractor, part-time',
  // 3 · Experience
  'q-5sec': "That we're a real distributor with deep stock, contract pricing, and same-day shipping — not a marketplace reseller.",
  'q-brand': 'Logo only',
  'q-lookup': 'Mostly by part number and manufacturer number, then by category and application.',
  'q-skus': '10–100K',
  'q-topcats': 'Abrasives, Fasteners, Safety & PPE, Power Tools',
  'q-convince': 'Net-30 terms, same-day shipping, real technical specs, and a rep they can call.',
  'q-guest': 'Login to see',
  'q-custpricing': 'Yes',
  // 4 · Discovery
  'q-attrs': 'Size/diameter, grit, material, brand, thread size, and compliance rating.',
  'q-dataq': 'Messy',
  'q-card': 'Part number, price (contract price when signed in), stock status, brand, and a quick-add quantity.',
  'q-stock': 'By location',
  'q-partsearch': 'Critical',
  'q-crossref': 'Yes',
  'q-ordersize': '5–20',
  'q-compare': 'Yes',
  // 5 · Conversion
  'q-pricing': 'List price with customer-specific contract pricing and quantity breaks; a handful of negotiated SKUs.',
  'q-qtybreaks': 'Yes',
  'q-uom': 'Each / case',
  'q-techcontent': 'Spec tables, datasheets (PDF), SDS sheets, and CAD models for select lines.',
  'q-assets': 'Shared drive and vendor portals, plus PDFs stored in the ERP',
  'q-leadtime': 'Varies',
  'q-quote': 'Yes',
  'q-rep': 'Yes',
  // 6 · Revenue
  'q-aov': '$5–50K',
  'q-friction': 'Freight quoting for LTL, PO entry, and tax exemption — buyers give up and call instead.',
  'q-paymethods': ['Credit card', 'PO / net terms', 'ACH'],
  'q-terms': 'Credit application reviewed by finance, usually 2–3 days; limits set per account.',
  'q-freight': 'Parcel for small orders, LTL freight for pallets; some hazmat (aerosols); will-call at two branches.',
  'q-split': 'Yes',
  'q-freightquote': 'Yes',
  'q-taxexempt': 'Yes',
  // 7 · Unified
  'q-roles': 'Yes — purchasing agents place orders, plant managers approve above a threshold, and each account sets spending limits.',
  'q-accounts': '1–10K',
  'q-quoteflow': "Today it's email and PDFs back and forth, then re-keyed into the ERP — slow and error-prone.",
  'q-repsorder': 'Yes',
  'q-calls': 'Invoice copies, order status, tracking, and reordering past items.',
  'q-payinvoice': 'Yes',
  'q-repeat': 'Yes',
  'q-punchout': 'Yes',
  // 8 · Project
  'q-launch': 'Q3 next year, ahead of the ERP renewal',
  'q-deadlines': "ERP contract renews in nine months; we want to avoid re-signing a commerce module we won't use.",
  'q-phased': 'Phased',
  'q-budget': '$150–300K',
  'q-signoff': 'Karen Ruiz (VP Ecommerce), with CFO approval',
  'q-internal': 'Karen owns the project, Tom (IT) owns integrations, Priya owns product data, marketing supports content.',
  'q-capacity': 'Some',
  'q-procurement': 'Proposal review, legal for the MSA, then a procurement PO — about 3–4 weeks.',
  // 9 · Growth
  'q-support': 'Growth retainer',
  'q-dayto': "Marketing plus Karen's team, with our retainer for larger changes",
  'q-metrics': 'Online revenue %, new account signups, reorder rate, and order-entry call volume.',
  'q-analytics': 'GA4 plus ERP reports',
  'q-testing': 'Yes',
  'q-phase2': 'Punchout integrations, a mobile app for reps, and international shipping.',
  'q-newchannels': ['Marketplaces', 'International'],
  'q-marketing': ['SEO', 'Email / SMS'],
  // 10 · Enclosing
  'q-missed': 'How we migrate 20 years of order history, and whether customers keep their existing logins.',
  'q-risk': "Product-data quality — if attributes aren't cleaned up, filtering and search won't deliver.",
  'q-agencies': 'Worked with a large agency before — great design, weak grasp of B2B/ERP realities. We want a partner who gets distribution.',
  'q-comms': 'Weekly standups, Slack, and a shared board',
  'q-proposal': 'Three weeks from today',
  'q-audience': 'Karen Ruiz (VP Ecommerce) and the CFO',
  'q-confidential': "We're quietly evaluating one competitor's platform too — please keep this engagement discreet.",
  'q-homerun': 'Launch on time, hit 30% online revenue, and have reps actually prefer the new tools.',
};

function discoveryHandleFromWebsite(website, company) {
  let h = (website || '').toString().trim().toLowerCase();
  h = h.replace(/^https?:\/\//, '').replace(/^www\./, '');
  h = h.split('/')[0].split('?')[0].split(':')[0];   // host only
  h = h.split('.')[0];                                // main label before first dot
  h = h.replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  if (!h) h = normalizeBlueprintId(company || 'client');
  return h || 'client';
}

async function uniqueDiscoveryHandle(env, base) {
  let h = base;
  for (let i = 2; i <= 50; i++) {
    const existing = await env.BLUEPRINT_AUTH.get(`dischandle:${h}`);
    if (!existing) return h;
    h = `${base}-${i}`;
  }
  return `${base}-${genRandSlug()}`;
}

async function getDiscoveryByHandle(env, handle) {
  const clean = (handle || '').toString().trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
  if (!clean) return null;
  // The training demo always resolves, even if no KV record exists.
  if (clean === DEMO_DISCOVERY_HANDLE) {
    const id = await env.BLUEPRINT_AUTH.get(`dischandle:${clean}`);
    if (id) {
      const raw = await env.BLUEPRINT_AUTH.get(`discovery:${id}`);
      if (raw) { try { return { demo: true, id, ...JSON.parse(raw) }; } catch {} }
    }
    return { demo: true, ...DEMO_DISCOVERY };
  }
  const id = await env.BLUEPRINT_AUTH.get(`dischandle:${clean}`);
  if (!id) {
    // Company-folder alias: /<companyId>/discovery reaches the experience
    // with the company id, which may differ from the discovery handle.
    const co = await getCompany(env, clean);
    if (co && co.discoveryHandle && co.discoveryHandle !== clean) {
      return getDiscoveryByHandle(env, co.discoveryHandle);
    }
    return null;
  }
  const raw = await env.BLUEPRINT_AUTH.get(`discovery:${id}`);
  if (!raw) return null;
  try { return { id, ...JSON.parse(raw) }; } catch { return null; }
}

function discoveryAllowlist(disc) {
  const emails = [];
  if (disc.leadContact && disc.leadContact.email) emails.push(disc.leadContact.email.toLowerCase());
  for (const c of (disc.associatedContacts || [])) {
    if (c && c.email) emails.push(c.email.toLowerCase());
  }
  return [...new Set(emails)];
}

// Name of the assigned contact for an email, so client submits report a real
// name without asking for it at the gate.
function discoveryContactName(disc, email) {
  const e = (email || '').toLowerCase();
  if (disc.leadContact && (disc.leadContact.email || '').toLowerCase() === e) return disc.leadContact.name || '';
  for (const c of (disc.associatedContacts || [])) {
    if (c && (c.email || '').toLowerCase() === e) return c.name || '';
  }
  return '';
}

async function getDiscoveryAnswers(env, id) {
  const raw = await env.BLUEPRINT_AUTH.get(`discans:${id}`);
  if (!raw) return { answers: {}, activeStepIdx: 0, unlockedIdx: 0, status: 'new' };
  try {
    const p = JSON.parse(raw);
    return {
      answers: p.answers || {},
      activeStepIdx: p.activeStepIdx || 0,
      unlockedIdx: p.unlockedIdx || 0,
      status: p.status || 'new',
      updatedAt: p.updatedAt || '',
      updatedBy: p.updatedBy || '',
    };
  } catch { return { answers: {}, activeStepIdx: 0, unlockedIdx: 0, status: 'new' }; }
}

function sanitizeAnswers(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  let n = 0;
  for (const k of Object.keys(raw)) {
    if (n++ >= 400) break;
    const key = k.toString().slice(0, 80);
    const v = raw[k];
    if (Array.isArray(v)) {
      out[key] = v.slice(0, 40).map((x) => String(x == null ? '' : x).slice(0, 400));
    } else if (v == null) {
      out[key] = '';
    } else {
      out[key] = String(v).slice(0, 8000);
    }
  }
  return out;
}

// A discovery bearer session (client, passcode-authed). Distinct from
// blueprint sessions by kind; bound to one discovery id + IP/UA.
async function getDiscoverySession(env, token) {
  if (!token) return null;
  const raw = await env.BLUEPRINT_AUTH.get(`session:${token}`);
  if (!raw) return null;
  try {
    const s = JSON.parse(raw);
    return s.kind === 'discovery' ? s : null;
  } catch { return null; }
}

// Resolve who's acting on a discovery: an admin (cookie) or a passcode
// client (token in the body). Returns { role, email, name } or null.
async function resolveDiscoveryActor(request, env, body, disc) {
  const admin = await getApprovedAdmin(request, env);
  if (admin) return { role: 'admin', email: admin.email, name: admin.name || admin.email };
  // A signed-in portal customer opens their own company's discovery with
  // no extra gate — the portal cookie is the session, re-validated against
  // the company's current contacts.
  const fresh = await getFreshPortalSession(request, env);
  if (fresh) {
    const { sess: portal, co } = fresh;
    if (co.discoveryHandle === disc.handle || (disc.companyId && disc.companyId === co.id)) {
      return { role: 'client', email: portal.email || '', name: portal.name || portal.email || 'Client' };
    }
  }
  const token = (body.token || '').toString().trim();
  const sess = await getDiscoverySession(env, token);
  if (sess && sess.discoveryId === disc.id && sessionBindingOk(sess, request)) {
    return { role: 'client', email: sess.email || '', name: sess.name || sess.email || 'Client' };
  }
  return null;
}

// Public: minimal meta so the gate/welcome can render before auth.
async function handleDiscoveryMeta(request, env) {
  const url = new URL(request.url);
  const disc = await getDiscoveryByHandle(env, url.searchParams.get('handle'));
  if (!disc) return json(404, { ok: false, error: 'Discovery not found' });
  const admin = await getApprovedAdmin(request, env);
  // Pre-auth, expose only what the welcome/gate screen needs to brand itself.
  // The address and AI business profile are shown to the team (admin) only,
  // so a guessable handle can't leak a client's details before sign-in.
  return json(200, {
    ok: true,
    handle: disc.handle,
    company: disc.company || '',
    clientName: disc.company || disc.client || '',
    palette: disc.palette || null,
    hasLogo: !!disc.hasLogo,
    status: disc.status || 'new',
    isAdmin: !!admin,
    ...(admin ? { address: disc.address || '', profile: disc.profile || null } : {}),
  });
}

async function handleDiscoveryRequestCode(request, env) {
  let body;
  try { body = await request.json(); } catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  const emailRaw = (body.email || '').toString().trim();
  if (!emailRaw || emailRaw.length > 254 || !EMAIL_RE.test(emailRaw)) return json(400, { ok: false, error: 'Enter a valid email' });
  const email = emailRaw.toLowerCase();
  // Per-IP limits first, so the allowlist answer below can't be used to probe
  // which emails belong to a discovery at any speed.
  const ip = clientIp(request);
  if (!memoryLimit(`disccode:${ip}`, 10, 15 * 60)) return json(429, { ok: false, error: 'Too many code requests. Wait a few minutes and try again.' });
  if (ip && !(await rateLimit(env, `disccode:ip:${ip}`, 10, 15 * 60))) {
    return json(429, { ok: false, error: 'Too many code requests. Wait a few minutes and try again.' });
  }
  const disc = await getDiscoveryByHandle(env, body.handle);
  if (!disc) return json(404, { ok: false, error: 'Discovery not found' });

  // Strict allowlist: only the clients assigned to this discovery (lead +
  // associated contacts) can ever request a passcode. The Uncap team opens
  // it through the admin dashboard (cookie auth), not this gate, except the
  // training demo, which any @uncap.com teammate can unlock by passcode.
  const allow = discoveryAllowlist(disc);
  const allowed = allow.includes(email) || (disc.demo && email.endsWith('@uncap.com'));
  if (!allowed) {
    return json(403, { ok: false, error: 'This discovery is restricted. Use the email it was sent to.' });
  }
  {
    const okEmail = await rateLimit(env, `disccode:email:${disc.id}:${encodeURIComponent(email)}`, 3, 15 * 60);
    const okDay = await rateLimit(env, `disccode:day:${disc.id}:${encodeURIComponent(email)}`, 10, 24 * 60 * 60);
    if (!okEmail || !okDay) return json(429, { ok: false, error: 'Too many code requests. Wait a few minutes and try again.' });
  }
  const code = genCode();
  await env.BLUEPRINT_AUTH.put(`disccode:${disc.id}:${encodeURIComponent(email)}`, code, { expirationTtl: CODE_TTL_SECONDS });
  await env.BLUEPRINT_AUTH.delete(`disctries:${disc.id}:${encodeURIComponent(email)}`).catch(() => {});
  try {
    await sendCodeEmail(env, { to: email, code, label: 'Discovery' });
    return json(200, { ok: true });
  } catch (err) {
    console.error('discovery sendCodeEmail failed:', err && err.message);
    return json(502, { ok: false, error: 'Could not send the code right now. Try again shortly.' });
  }
}

async function handleDiscoveryVerify(request, env) {
  let body;
  try { body = await request.json(); } catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  const email = (body.email || '').toString().trim().toLowerCase();
  const code = (body.code || '').toString().trim();
  if (!email || !code) return json(400, { ok: false, error: 'Enter your code' });
  if (email.length > 254 || !EMAIL_RE.test(email)) return json(400, { ok: false, error: 'Enter a valid email' });
  const disc = await getDiscoveryByHandle(env, body.handle);
  if (!disc) return json(404, { ok: false, error: 'Discovery not found' });
  // Only assigned contacts hold a code, but re-check the allowlist here too.
  if (!discoveryAllowlist(disc).includes(email) && !(disc.demo && email.endsWith('@uncap.com'))) {
    return json(403, { ok: false, error: 'This discovery is restricted.' });
  }
  const name = stripHeaderValue(discoveryContactName(disc, email)).slice(0, 200) || email.split('@')[0];

  const ip = clientIp(request);
  if (!memoryLimit(`discverify:${ip}`, 20, 10 * 60) || !memoryLimit(`discverify:em:${disc.id}:${email}`, 10, 10 * 60)) {
    return json(429, { ok: false, error: 'Too many attempts. Wait a few minutes and try again.' });
  }
  if (ip && !(await rateLimit(env, `discverify:${ip}`, 20, 10 * 60, { strict: true }))) {
    return json(429, { ok: false, error: 'Too many attempts. Wait a few minutes and try again.' });
  }
  if (!(await rateLimit(env, `discverify:em:${disc.id}:${encodeURIComponent(email)}`, 10, 10 * 60, { strict: true }))) {
    return json(429, { ok: false, error: 'Too many attempts. Wait a few minutes and try again.' });
  }
  const lockKey = `disclock:${disc.id}:${encodeURIComponent(email)}`;
  if (await env.BLUEPRINT_AUTH.get(lockKey).catch(() => '1')) {
    return json(429, { ok: false, error: 'Too many attempts. Request a new code in a few minutes.' });
  }
  const key = `disccode:${disc.id}:${encodeURIComponent(email)}`;
  const triesKey = `disctries:${disc.id}:${encodeURIComponent(email)}`;
  const stored = await env.BLUEPRINT_AUTH.get(key);
  if (!stored || !timingSafeEqual(stored, code)) {
    const tries = (parseInt(await env.BLUEPRINT_AUTH.get(triesKey), 10) || 0) + 1;
    if (stored && tries >= MAX_CODE_ATTEMPTS) {
      await env.BLUEPRINT_AUTH.delete(key).catch(() => {});
      await env.BLUEPRINT_AUTH.delete(triesKey).catch(() => {});
      await env.BLUEPRINT_AUTH.put(lockKey, '1', { expirationTtl: 15 * 60 }).catch(() => {});
    } else {
      await env.BLUEPRINT_AUTH.put(triesKey, String(tries), { expirationTtl: CODE_TTL_SECONDS }).catch(() => {});
    }
    return json(401, { ok: false, error: 'Invalid or expired code. Request a new one if needed.' });
  }
  await env.BLUEPRINT_AUTH.delete(key);
  await env.BLUEPRINT_AUTH.delete(triesKey).catch(() => {});

  const token = genToken();
  await env.BLUEPRINT_AUTH.put(
    `session:${token}`,
    JSON.stringify({ kind: 'discovery', discoveryId: disc.id, handle: disc.handle, email, name, ip, userAgent: clientUa(request), ts: Date.now() }),
    { expirationTtl: SESSION_TTL_SECONDS }
  );
  return json(200, { ok: true, token, role: 'client', name });
}

// Load answers + progress. Admin (cookie) or client (token in query/body).
async function handleDiscoveryGetAnswers(request, env) {
  const url = new URL(request.url);
  const disc = await getDiscoveryByHandle(env, url.searchParams.get('handle'));
  if (!disc) return json(404, { ok: false, error: 'Discovery not found' });
  const actor = await resolveDiscoveryActor(request, env, { token: url.searchParams.get('token') || '' }, disc);
  if (!actor) {
    // Piggyback the public meta on the 401 so the client's pre-gate flow is
    // one round trip (it used to follow up with GET /api/discovery/meta).
    return json(401, {
      ok: false, error: 'Not authorised',
      meta: {
        handle: disc.handle,
        company: disc.company || '',
        clientName: disc.company || disc.client || '',
        palette: disc.palette || null,
        hasLogo: !!disc.hasLogo,
        status: disc.status || 'new',
      },
    });
  }
  // The training demo always returns the full example set, every step
  // unlocked, and never reads persisted answers.
  if (disc.demo) {
    return json(200, {
      ok: true, role: actor.role, company: disc.company || '',
      clientName: disc.company || disc.client || '', handle: disc.handle,
      answers: DEMO_ANSWERS, activeStepIdx: 0, unlockedIdx: 9, status: 'complete',
    });
  }
  const data = await getDiscoveryAnswers(env, disc.id);
  return json(200, {
    ok: true,
    role: actor.role,
    company: disc.company || '',
    clientName: disc.company || disc.client || '',
    address: disc.address || '',
    profile: disc.profile || null,
    palette: disc.palette || null,
    hasLogo: !!disc.hasLogo,
    handle: disc.handle,
    answers: data.answers,
    activeStepIdx: data.activeStepIdx,
    unlockedIdx: data.unlockedIdx,
    status: disc.status || data.status || 'new',
  });
}

async function writeDiscoveryStatus(env, disc, status) {
  if (disc.status === status) return;
  disc.status = status;
  const { id, ...rest } = disc;
  await env.BLUEPRINT_AUTH.put(`discovery:${id}`, JSON.stringify(rest)).catch(() => {});
}

// Admin autosave (continuous during the call) — also flips status to
// in_progress on first save, and to complete when the admin finishes.
async function handleDiscoverySaveAnswers(request, env, ctx) {
  let body;
  try { body = await request.json(); } catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  const disc = await getDiscoveryByHandle(env, body.handle);
  if (!disc) return json(404, { ok: false, error: 'Discovery not found' });
  const actor = await resolveDiscoveryActor(request, env, body, disc);
  if (!actor) return json(401, { ok: false, error: 'Not authorised' });
  if (actor.role !== 'admin') return json(403, { ok: false, error: 'Admin only' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  // The training demo is read-only — accept saves but never persist, so it
  // stays pristine no matter who clicks through it.
  if (disc.demo) return json(200, { ok: true, status: 'complete', demo: true });

  const prev = await getDiscoveryAnswers(env, disc.id);
  const answers = sanitizeAnswers(body.answers);
  const activeStepIdx = Math.max(0, Math.min(9, parseInt(body.activeStepIdx, 10) || 0));
  const unlockedIdx = Math.max(0, Math.min(9, parseInt(body.unlockedIdx, 10) || 0));
  const complete = body.complete === true;
  const status = complete ? 'complete' : (disc.status === 'complete' ? 'complete' : 'in_progress');

  await env.BLUEPRINT_AUTH.put(`discans:${disc.id}`, JSON.stringify({
    answers, activeStepIdx, unlockedIdx, status,
    updatedAt: new Date().toISOString(), updatedBy: actor.email,
  }));
  await writeDiscoveryStatus(env, disc, status);

  if (complete && prev.status !== 'complete') {
    await logActivity(env, ctx, { type: 'status', entity: 'discovery', id: disc.id, name: disc.company || disc.handle, actor: actor.email, detail: 'Discovery completed' }, request);
  } else if (prev.status === 'new') {
    await logActivity(env, ctx, { type: 'edited', entity: 'discovery', id: disc.id, name: disc.company || disc.handle, actor: actor.email, detail: 'Discovery started' }, request);
  }
  return json(200, { ok: true, status });
}

// Client submit — diff against what's stored, save, and report the change
// set on the dashboard activity feed with a viewable payload.
async function handleDiscoverySubmit(request, env, ctx) {
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  let body;
  try { body = await request.json(); } catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  const disc = await getDiscoveryByHandle(env, body.handle);
  if (!disc) return json(404, { ok: false, error: 'Discovery not found' });
  const actor = await resolveDiscoveryActor(request, env, body, disc);
  if (!actor) return json(401, { ok: false, error: 'Not authorised' });
  // Blunt a submit flood: the write + activity row per call is the cost.
  if (!memoryLimit(`discsubmit:${disc.id}:${actor.email}`, 12, 10 * 60)) {
    return json(429, { ok: false, error: 'Too many submissions. Wait a few minutes.' });
  }
  // Training demo: accept the submit but never persist or report it.
  if (disc.demo) return json(200, { ok: true, changed: 0, demo: true });

  const prev = await getDiscoveryAnswers(env, disc.id);
  const next = sanitizeAnswers(body.answers);
  const labels = (body.labels && typeof body.labels === 'object') ? body.labels : {};

  // Compute the diff (added + changed entries) so the admin can review
  // exactly what the client touched.
  const changes = [];
  const norm = (v) => Array.isArray(v) ? v.join(', ') : (v == null ? '' : String(v));
  for (const qid of Object.keys(next)) {
    const before = norm(prev.answers[qid]);
    const after = norm(next[qid]);
    if (after !== before && after.trim() !== '') {
      changes.push({
        qid,
        label: (labels[qid] || qid).toString().slice(0, 200),
        before: before.slice(0, 800),
        after: after.slice(0, 800),
        isNew: before.trim() === '',
      });
    }
    if (changes.length >= 200) break;
  }

  const merged = { ...prev.answers, ...next };
  await env.BLUEPRINT_AUTH.put(`discans:${disc.id}`, JSON.stringify({
    answers: merged,
    activeStepIdx: prev.activeStepIdx, unlockedIdx: prev.unlockedIdx,
    status: disc.status === 'complete' ? 'complete' : 'in_progress',
    updatedAt: new Date().toISOString(), updatedBy: actor.email,
  }));

  if (changes.length) {
    const ts = Date.now();
    const ref = `${(9_999_999_999_999 - ts).toString(36).padStart(10, '0')}:${genRandSlug()}`;
    await env.BLUEPRINT_AUTH.put(`discsub:${disc.id}:${ref}`, JSON.stringify({
      discoveryId: disc.id, handle: disc.handle, company: disc.company || '',
      by: actor.name, email: actor.email, at: new Date(ts).toISOString(), changes,
    }), { expirationTtl: ACCESS_LOG_TTL_SECONDS });
    const who = actor.name || actor.email || 'A client';
    await logActivity(env, ctx, {
      type: 'disc-update', entity: 'discovery', id: disc.id,
      name: disc.company || disc.handle, actor: who,
      detail: `${changes.length} ${changes.length === 1 ? 'entry' : 'entries'} updated`,
      ref: `${disc.id}:${ref}`,
    }, request);
  }
  return json(200, { ok: true, changed: changes.length });
}

// Admin: fetch a stored client-submission change set for the activity popup.
async function handleAdminDiscoverySubmission(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  const ref = (new URL(request.url).searchParams.get('ref') || '').trim();
  // ref is disc.id + ':' + submissionId, each of which is itself
  // "<base36ts>:<hexslug>", so the full value is 4 colon-joined alnum parts.
  if (ref.length > 120 || !/^[a-z0-9]+(:[a-z0-9]+){1,5}$/i.test(ref)) return json(400, { ok: false, error: 'Bad ref' });
  const raw = await env.BLUEPRINT_AUTH.get(`discsub:${ref}`);
  if (!raw) return json(404, { ok: false, error: 'Not found' });
  try { return json(200, { ok: true, submission: JSON.parse(raw) }); }
  catch { return json(404, { ok: false, error: 'Not found' }); }
}

// ----------------------------------------------------------------------------
// Email senders — both routes go through Cloudflare's send_email binding.
//
// Important constraint: send_email is restricted to addresses that are
// already registered + verified as destination addresses in Cloudflare
// Email Routing on the worker's zone. Sends to unverified addresses
// fail with an error from Cloudflare's side.
// ----------------------------------------------------------------------------

// Shared branded email shell — cream canvas, Uncap wordmark + lime mark, a
// white content card, and a muted footer. Table-based with inline styles and
// no external images so it renders consistently across email clients (Gmail,
// Outlook, Apple Mail). `bodyHtml` is trusted, pre-escaped markup.
const EMAIL_SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Helvetica,Arial,sans-serif";
const EMAIL_MONO = "'SFMono-Regular',ui-monospace,Menlo,Consolas,monospace";

function emailShell({ eyebrow, bodyHtml }) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"></head>
<body style="margin:0;padding:0;background:#F2EFE7;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F2EFE7;">
    <tr><td align="center" style="padding:36px 16px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:524px;">
        <tr><td style="padding:0 2px 18px;">
          <span style="font-family:${EMAIL_SANS};font-weight:800;font-size:19px;letter-spacing:.01em;color:#0A0A0A;">Uncap</span><span style="display:inline-block;width:6px;height:6px;border-radius:50%;background:#E8FF4E;margin:0 0 1px 3px;"></span>
          ${eyebrow ? `<div style="font-family:${EMAIL_MONO};font-size:10.5px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:#8A8578;margin-top:12px;">${escapeHtml(eyebrow)}</div>` : ''}
        </td></tr>
        <tr><td style="background:#FFFFFF;border:1px solid #E7E3D8;border-radius:14px;padding:34px 32px;font-family:${EMAIL_SANS};color:#1A1A17;">
          ${bodyHtml}
        </td></tr>
        <tr><td style="padding:18px 2px 0;font-family:${EMAIL_MONO};font-size:10.5px;letter-spacing:.06em;color:#A19D91;">
          Uncap · <a href="https://${GO_HOST}" style="color:#A19D91;text-decoration:none;">go.uncap.com</a>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

async function sendCodeEmail(env, { to, code, blueprintId, label }) {
  const what = label || 'Blueprint';
  const subject = `Your Uncap ${what} sign-in code`;
  const text =
    `Here's your Uncap ${what} sign-in code:\n\n` +
    `    ${code}\n\n` +
    `Enter it to sign in. For your security, it expires in 10 minutes.\n\n` +
    `Didn't request this? You can safely ignore this email — no changes will be made.\n\n` +
    `Uncap · go.uncap.com`;
  const bodyHtml = `
    <p style="font-size:18px;font-weight:700;letter-spacing:-0.01em;margin:0 0 8px;color:#0A0A0A;">Here's your sign-in code</p>
    <p style="font-size:14.5px;line-height:1.6;margin:0 0 22px;color:#54503F;">Enter this 6-digit code to open your Uncap ${escapeHtml(what)}. For your security, it expires in 10 minutes.</p>
    <div style="font-family:${EMAIL_MONO};font-size:30px;letter-spacing:9px;font-weight:700;text-align:center;color:#0A0A0A;background:#F7F6F1;border:1px solid #E7E3D8;border-radius:10px;padding:20px 12px;margin:0 0 22px;">${escapeHtml(code)}</div>
    <p style="font-size:12.5px;line-height:1.6;margin:0;color:#8A8578;">Didn't request this code? You can safely ignore this email — no changes will be made to your account.</p>`;
  const html = emailShell({ eyebrow: `${what} · Sign in`, bodyHtml });
  await sendViaCloudflareEmail(env, { to, subject, text, html });
}

// Branded portal-invite email. Same transport + HTML style as the passcode
// email; tells the contact their private portal is ready and links to it.
async function sendCompanyInvite(env, company, contact) {
  const link = `https://${GO_HOST}/${company.id}/company`;
  const co = company.name || 'your company';
  const hi = contact.name ? contact.name.split(' ')[0] : 'there';
  const subject = `Your Uncap Hub for ${co} is ready`;
  const text =
    `Hi ${hi},\n\n` +
    `We've set up your private Uncap Hub for ${co} — one place to follow your project from start to launch: your company details, estimate, discovery, and blueprint proposal, all in a single view.\n\n` +
    `Open your Hub:\n${link}\n\n` +
    `To sign in, enter this email address (${contact.email}) and we'll send you a secure 6-digit code. No password to remember.\n\n` +
    `We're looking forward to working with you.\n— The Uncap team\n\n` +
    `Uncap · go.uncap.com`;
  const bodyHtml = `
    <p style="font-size:20px;font-weight:800;letter-spacing:-0.015em;margin:0 0 12px;color:#0A0A0A;">Welcome, ${escapeHtml(hi)}.</p>
    <p style="font-size:15px;line-height:1.65;margin:0 0 6px;color:#3A3730;">We've set up your private Uncap Hub for <b style="color:#0A0A0A;">${escapeHtml(co)}</b> — one place to follow your project from start to launch: your company details, estimate, discovery, and blueprint proposal, all in a single view.</p>
    <p style="margin:24px 0 6px;"><a href="${escapeHtml(link)}" style="display:inline-block;background:#0A0A0A;color:#FFFFFF;text-decoration:none;font-size:15px;font-weight:650;border-radius:8px;padding:14px 28px;">Open your Hub &rarr;</a></p>
    <p style="font-size:13.5px;line-height:1.6;margin:18px 0 0;color:#54503F;">To sign in, enter this email address (<b style="color:#1A1A17;">${escapeHtml(contact.email)}</b>) and we'll send you a secure 6-digit code — no password to remember.</p>
    <p style="font-size:14.5px;line-height:1.6;margin:24px 0 0;color:#3A3730;">We're looking forward to working with you.<br><span style="color:#8A8578;">— The Uncap team</span></p>`;
  const html = emailShell({ eyebrow: 'Hub · Invitation', bodyHtml });
  await sendViaCloudflareEmail(env, { to: contact.email, subject, text, html });
}

// Send portal invites to a company's contacts (approved admin). Returns a
// per-recipient result so the UI can report which addresses the Cloudflare
// transport accepted (unverified destinations fail).
async function handleAdminCompanyInvite(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  let body;
  try { body = await request.json(); } catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  const rec = await getCompany(env, body.id);
  if (!rec) return json(404, { ok: false, error: 'Company not found' });

  // Target = the requested subset, else every contact on the company.
  const all = [rec.leadContact, ...(rec.contacts || [])].filter((c) => c && c.email);
  const wanted = Array.isArray(body.emails) && body.emails.length
    ? new Set(body.emails.map((e) => e.toString().toLowerCase()))
    : null;
  const targets = all.filter((c) => !wanted || wanted.has(c.email.toLowerCase()));
  if (!targets.length) return json(400, { ok: false, error: 'No contacts to invite' });

  rec.invites = rec.invites && typeof rec.invites === 'object' ? rec.invites : {};
  const results = [];
  for (const c of targets) {
    try {
      await sendCompanyInvite(env, rec, c);
      rec.invites[c.email.toLowerCase()] = { at: new Date().toISOString(), by: sess.email };
      results.push({ email: c.email, ok: true });
    } catch (err) {
      results.push({ email: c.email, ok: false, error: (err && err.message) || 'send failed' });
    }
  }
  const sent = results.filter((r) => r.ok).length;
  if (sent) {
    await putCompany(env, rec);
    await logActivity(env, null, { type: 'view', entity: 'company', id: rec.id, name: rec.name, actor: sess.email, detail: `Portal invite sent to ${sent} contact${sent === 1 ? '' : 's'}` }, request);
  }
  return json(200, { ok: true, results, invites: rec.invites });
}

// Internal recipients for every Blueprint notification (view + sign).
// Hardcoded here rather than read from env because the deploy runs with
// `wrangler deploy --keep-vars`, so wrangler.toml var edits don't take
// effect — the dashboard vars win. Any addresses set in env.NOTIFY_EMAIL
// (comma-separated) are merged in on top, deduped.
const NOTIFY_RECIPIENTS = ['denis@uncap.com'];

function notifyRecipients(env) {
  const fromEnv = (env.NOTIFY_EMAIL || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const all = [...NOTIFY_RECIPIENTS.map((s) => s.toLowerCase()), ...fromEnv];
  return [...new Set(all)].filter((e) => !isRemovedAdmin(e));
}

// Blueprint news in Slack, through the same Slack app the uncap.com site uses:
// its bot token (SLACK_BOT_TOKEN, a secret in the Cloudflare dashboard) posts
// with chat.postMessage. Signings are celebrated in #uncap
// (SLACK_SIGNED_CHANNEL overrides; an incoming webhook SLACK_SIGNED_WEBHOOK_URL
// works instead of the token), client views go to #sales
// (SLACK_VIEWS_CHANNEL overrides). Channel ids aren't secret; private
// channels need the app invited. Best-effort: Slack never blocks a signature
// or a page load. Posts carry people's names and titles, never their email.
const SLACK_SIGNED_CHANNEL_FALLBACK = 'C08ETD66CF6'; // #uncap
const SLACK_VIEWS_CHANNEL_FALLBACK = 'C0AM78E2F36';  // #sales
const slackEsc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const slackField = (label, v) => (v ? { type: 'mrkdwn', text: `*${label}*\n${slackEsc(v)}` } : null);

async function slackPost(env, channel, body, hook = '') {
  const token = (env.SLACK_BOT_TOKEN || '').trim();
  if (!token && !hook) return;
  const resp = token
    ? await fetch('https://slack.com/api/chat.postMessage', {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8', authorization: `Bearer ${token}` },
      body: JSON.stringify({ channel, ...body }),
    })
    : await fetch(hook, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  // chat.postMessage answers 200 with ok:false on errors (not_in_channel, ...).
  const out = token ? await resp.json().catch(() => ({})) : { ok: resp.ok };
  if (!out.ok) console.error('slack post', resp.status, out.error || '');
  return { ok: !!out.ok, channel, error: out.error || '' };
}

// TEMPORARY: the owner opens /api/admin/slack-view-test to post one labeled
// test view card to #sales and see Slack's answer. Remove after.
async function handleAdminSlackViewTest(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!isSuperAdmin(sess.email)) return json(403, { ok: false, error: 'Admin only.' });
  const bpId = 'farmersequip';
  const [co, meta] = await Promise.all([findCompanyByBlueprintId(env, bpId), getBpMeta(env, bpId)]);
  if (!co) return json(404, { ok: false, error: 'Test company not found' });
  const res = await announceBlueprintView(env, { bpId, email: '', name: 'Test Viewer', co, expiresAt: meta.expiresAt || '', test: true });
  return json(200, res || { ok: false });
}

// What a Slack card says about a blueprint: client, page value, number,
// owner, lead channel and the Go link. `co` skips the company lookup when the
// caller already has it.
async function blueprintSlackFacts(env, bpId, co) {
  const reg = BLUEPRINT_REGISTRY.find((b) => b.id === bpId);
  const [draft, company, meta] = await Promise.all([
    reg ? null : blueprintDraft(env, bpId).catch(() => null),
    co || findCompanyByBlueprintId(env, bpId).catch(() => null),
    getBpMeta(env, bpId),
  ]);
  const page = reg || templateEntry(draft);
  const [value, names] = await Promise.all([
    page ? blueprintPageValue(env, page.dir) : '',
    draft && draft.createdBy ? adminNames(env, [draft.createdBy]) : null,
  ]);
  return {
    co: company,
    client: (company && company.name) || (reg && reg.name) || (draft && draft.name) || bpId,
    value: value || (draft && draft.content && draft.content.investment && draft.content.investment.total) || '',
    num: (reg && reg.num) || (company && padCompanyNo(company.no)) || '',
    owner: names ? names.get(draft.createdBy.toLowerCase()) || '' : '',
    lead: meta.channel || (reg && reg.channel) || '',
    link: `https://${GO_HOST}/admin/${company ? 'company/' + encodeURIComponent(company.id) : 'blueprints'}`,
  };
}

async function announceSignedBlueprint(env, { bpId, name, title, selection, paper }) {
  const hook = (env.SLACK_SIGNED_WEBHOOK_URL || '').trim();
  if (!(env.SLACK_BOT_TOKEN || '').trim() && !/^https:\/\/hooks\.slack\.com\//.test(hook)) return;
  const f = await blueprintSlackFacts(env, bpId);
  const pkg = (selection || '').replace(/\s*·\s*\$[\d,]+\s*$/, '');
  const value = ((selection || '').match(/\$[\d,]+\s*$/) || [''])[0] || f.value;
  const fields = [
    slackField('Client', f.client), slackField('Deal value', value),
    slackField('Signed by', [name, title].filter(Boolean).join(', ')), slackField('Package', pkg),
    slackField('Blueprint', f.num ? '#' + f.num : ''), slackField('Owner', f.owner), slackField('Channel', f.lead),
  ].filter(Boolean);
  const headline = `${f.client} signed${value ? ' · ' + value : ''}!`;
  await slackPost(env, (env.SLACK_SIGNED_CHANNEL || SLACK_SIGNED_CHANNEL_FALLBACK).trim(), {
    text: `:tada: ${headline}`,
    blocks: [
      { type: 'header', text: { type: 'plain_text', emoji: true, text: `:tada: ${headline}`.slice(0, 150) } },
      { type: 'section', text: { type: 'mrkdwn', text: `:champagne: *${slackEsc(f.client)}* just ${paper ? 'signed on paper' : 'signed their Blueprint'}. Huge win, team! :rocket::fire::raised_hands:` } },
      ...(fields.length ? [{ type: 'section', fields }] : []),
      { type: 'actions', elements: [{ type: 'button', text: { type: 'plain_text', text: 'Open in Go' }, url: f.link }] },
      { type: 'context', elements: [{ type: 'mrkdwn', text: ':confetti_ball: :partying_face: :moneybag: :trophy: :clinking_glasses:' }] },
    ],
  }, hook);
}

// A client contact opened their blueprint. The gate mints a session on every
// page load, so one note per viewer per blueprint per session window
// (bpviewnote:, TTL = SESSION_TTL_SECONDS); the team's own views never post.
async function announceBlueprintView(env, { bpId, email, name, co, expiresAt, test }) {
  if (!(env.SLACK_BOT_TOKEN || '').trim()) return { ok: false, error: 'No SLACK_BOT_TOKEN on this Worker' };
  if (!test) {
    if (/@uncap\.com$/i.test(email)) return;
    const key = `bpviewnote:${bpId}:${encodeURIComponent(email)}`;
    if (await env.BLUEPRINT_AUTH.get(key)) return;
    await env.BLUEPRINT_AUTH.put(key, '1', { expirationTtl: SESSION_TTL_SECONDS });
  }
  const [f, signed] = await Promise.all([
    blueprintSlackFacts(env, bpId, co),
    env.BLUEPRINT_AUTH.get(`bpsigned:${bpId}`).catch(() => null),
  ]);
  const c = [co.leadContact, ...(co.contacts || [])].find((x) => x && x.email === email) || {};
  const who = name || c.name || 'A contact';
  const valid = expiresAt ? new Date(expiresAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : '';
  const fields = [
    slackField('Viewer', [who, c.title].filter(Boolean).join(', ')), slackField('Client', f.client),
    slackField('Deal value', f.value), slackField('Status', signed ? 'Signed' : valid ? `Open, valid through ${valid}` : 'Open'),
    slackField('Blueprint', f.num ? '#' + f.num : ''), slackField('Owner', f.owner),
  ].filter(Boolean);
  const line = `${test ? 'TEST · ' : ''}${who} at ${f.client} is viewing their Blueprint`;
  return slackPost(env, (env.SLACK_VIEWS_CHANNEL || SLACK_VIEWS_CHANNEL_FALLBACK).trim(), {
    text: `:eyes: ${line}`,
    blocks: [
      { type: 'section', text: { type: 'mrkdwn', text: `:eyes: ${test ? '*TEST* · ' : ''}*${slackEsc(who)}* at *${slackEsc(f.client)}* is viewing their Blueprint right now.` } },
      ...(fields.length ? [{ type: 'section', fields }] : []),
      { type: 'actions', elements: [{ type: 'button', text: { type: 'plain_text', text: 'Open in Go' }, url: f.link }] },
    ],
  });
}

async function notifyAdmin(env, { subject, text }) {
  const bodyHtml = `
    <p style="font-size:15.5px;font-weight:700;letter-spacing:-0.01em;margin:0 0 14px;color:#0A0A0A;">${escapeHtml(subject)}</p>
    <div style="font-family:${EMAIL_MONO};font-size:12.5px;line-height:1.7;color:#3A3730;background:#F7F6F1;border:1px solid #E7E3D8;border-radius:8px;padding:14px 16px;white-space:pre-wrap;">${escapeHtml(text)}</div>`;
  const html = emailShell({ eyebrow: 'Internal notification', bodyHtml });
  const recipients = notifyRecipients(env);
  // Cloudflare's send_email binding delivers to one envelope recipient
  // per message, so fan out one email per recipient. Use allSettled so a
  // single failed/unverified destination doesn't suppress the others.
  const results = await Promise.allSettled(
    recipients.map((to) => sendViaCloudflareEmail(env, { to, subject, text, html }))
  );
  // If every send failed, surface the first error so the caller can react.
  if (results.length && results.every((r) => r.status === 'rejected')) {
    throw results[0].reason || new Error('All notification sends failed');
  }
}

async function sendViaCloudflareEmail(env, { to, subject, text, html }) {
  if (!env.NOTIFY_MAIL) {
    throw new Error('NOTIFY_MAIL binding is not configured');
  }
  const from = parseAddress(env.EMAIL_FROM || 'Uncap Blueprint <noreply@uncap.com>');
  const boundary = '----=_Part_' + crypto.randomUUID();
  // Strip CR/LF from every interpolated header value so no field can inject
  // extra headers into the raw MIME block.
  const fromDisplay = stripHeaderValue(from.display);
  const fromAddress = stripHeaderValue(from.address);
  const headers = [
    `From: ${fromDisplay ? `"${fromDisplay}" <${fromAddress}>` : fromAddress}`,
    `To: ${stripHeaderValue(to)}`,
    `Subject: ${stripHeaderValue(subject)}`,
    `Message-ID: <${crypto.randomUUID()}@uncap.com>`,
    `Date: ${new Date().toUTCString()}`,
    `MIME-Version: 1.0`,
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
  ].join('\r\n');
  const parts = [
    `--${boundary}`,
    `Content-Type: text/plain; charset=UTF-8`,
    `Content-Transfer-Encoding: base64`,
    ``,
    b64utf8(text),
    `--${boundary}`,
    `Content-Type: text/html; charset=UTF-8`,
    `Content-Transfer-Encoding: base64`,
    ``,
    b64utf8(html),
    `--${boundary}--`,
    ``,
  ].join('\r\n');
  await env.NOTIFY_MAIL.send(new EmailMessage(from.address, to, headers + '\r\n\r\n' + parts));
}

function parseAddress(input) {
  const trimmed = (input || '').trim();
  if (!trimmed) return { display: '', address: '' };
  const m = trimmed.match(/^\s*(.+?)\s*<([^>]+)>\s*$/);
  if (m) return { display: m[1].replace(/^"|"$/g, ''), address: m[2].trim() };
  return { display: '', address: trimmed };
}

function b64utf8(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.byteLength; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/(.{76})/g, '$1\r\n');
}

// ═══════════════════════════════════════════════════════════════════════════
// Companies — the portal's source of truth for every client we invite.
// Imported from Attio once by an admin, then owned and edited here; the
// discovery and blueprint creation flows read from these records, never
// from Attio directly. Files (RFP, technical brief, other documents) live
// alongside so proposals and pre-fills pull from the same place customers
// see in their portal.
//
// KV layout:
//   company:<id>          → record (no file bodies)
//   cologo:<id>           → { ct, data } logo, same shape as disclogo
//   cofile:<id>:<fid>     → { ct, name, data } uploaded document
//   portal_session:<tok>  → { email, name, companyId, ts }
//   pocode:<email> / potries:<email> → passcode state for portal login
// ═══════════════════════════════════════════════════════════════════════════

const PORTAL_COOKIE = '__Host-bp_portal';
const PORTAL_SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days
const COMPANY_FILE_KINDS = ['rfp', 'brief', 'doc'];
const COMPANY_MAX_FILES = 14;

function companySlug(name) {
  const s = (name || '').toString().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return s || 'company';
}

// A new company never takes an id that still names someone else's blueprint
// (a shipped registry page, or a lingering bp:<id> draft): several paths
// grant a blueprint to the company whose id matches it.
async function uniqueCompanyId(env, base) {
  if (PORTAL_RESERVED.has(base)) base = `${base}-co`;
  for (let i = 0; i < 20; i++) {
    const candidate = i === 0 ? base : `${base}-${i + 1}`;
    if (BLUEPRINT_REGISTRY.some((b) => b.id === candidate)) continue;
    const [co, bp] = await Promise.all([env.BLUEPRINT_AUTH.get(`company:${candidate}`), env.BLUEPRINT_AUTH.get(`bp:${candidate}`)]);
    if (!co && !bp) return candidate;
  }
  return `${base}-${genToken().slice(0, 6)}`;
}

// A company contact: like sanitizeContact but keeps the person's title.
function sanitizeCoContact(raw) {
  const c = sanitizeContact(raw);
  if (!c) return null;
  c.title = ((raw && raw.title) || '').toString().trim().slice(0, 120);
  return c;
}

function sanitizeCoContacts(raw, max) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const item of raw) {
    const c = sanitizeCoContact(item);
    if (c && !out.some((x) => x.email === c.email)) out.push(c);
    if (out.length >= (max || 20)) break;
  }
  return out;
}

// The editable field set shared by create and update.
function companyFieldsFrom(body) {
  return {
    name: (body.name || '').toString().trim().slice(0, 200),
    storeUrl: (body.storeUrl || '').toString().trim().slice(0, 300),
    address: (body.address || '').toString().trim().slice(0, 300),
    description: (body.description || '').toString().trim().slice(0, 2000),
    platform: (body.platform || '').toString().trim().slice(0, 120),
    erp: (body.erp || '').toString().trim().slice(0, 120),
    attioCompanyId: (body.attioCompanyId || '').toString().trim().slice(0, 100),
    leadContact: sanitizeCoContact(body.leadContact),
    contacts: sanitizeCoContacts(body.contacts),
    palette: sanitizePalette(body.palette),
  };
}

// Per-isolate company memo (same 5s window as the listCompanies memo, and
// busted alongside it). Blueprint pages resolve the company on EVERY sub-asset
// request (/​<id>/blueprint/<file>), so without this one page view costs
// 10-30 identical KV reads.
const _companyMemo = new Map(); // id → { at, json|null }
async function getCompany(env, id) {
  const clean = (id || '').toString().trim().toLowerCase();
  if (!/^[a-z0-9-]{1,60}$/.test(clean)) return null;
  const hit = _companyMemo.get(clean);
  if (hit && (Date.now() - hit.at) < CO_CACHE_MS) {
    return hit.json ? JSON.parse(hit.json) : null; // fresh copy; callers may mutate
  }
  const raw = await env.BLUEPRINT_AUTH.get(`company:${clean}`);
  // Bound the memo so probing many random slugs can't grow it without limit.
  if (_companyMemo.size > 2000) _companyMemo.clear();
  _companyMemo.set(clean, { at: Date.now(), json: raw || null });
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

async function putCompany(env, rec) {
  rec.updatedAt = new Date().toISOString();
  await writeCompany(env, rec);
  await bustPipelineCache(env);
  return rec;
}

// Every company write carries a small summary in KV metadata (blueprint,
// discovery handle, declined, contact emails when they fit), so lookups by
// those read one list() instead of every company record. comidx:v1
// backfilled the records written before this.
function companyMeta(rec) {
  const m = { bp: rec.blueprintId || '', dh: rec.discoveryHandle || '', x: rec.declined ? 1 : 0 };
  const em = companyEmails(rec);
  if (JSON.stringify(em).length <= 800) m.em = em;
  return m;
}
function writeCompany(env, rec) {
  return env.BLUEPRINT_AUTH.put(`company:${rec.id}`, JSON.stringify(rec), { metadata: companyMeta(rec) });
}
async function backfillCompanyMetaV1(env) {
  if (await env.BLUEPRINT_AUTH.get('comidx:v1')) return;
  const keys = await listAllKeys(env, 'company:');
  const todo = keys.filter((k) => !k.metadata).map((k) => k.name.slice(8));
  for (let i = 0; i < todo.length; i += 50) {
    await Promise.all(todo.slice(i, i + 50).map(async (id) => { const rec = await getCompany(env, id); if (rec) await writeCompany(env, rec); }));
  }
  await env.BLUEPRINT_AUTH.put('comidx:v1', '1');
}

// The company matching `full`, found through the list summaries: only
// candidates whose summary matches (or can't tell) are read, and each is
// re-checked on its full record. List metadata can lag a fresh edit by up to
// a minute, so a miss falls back to the full scan.
async function findCompanyBy(env, { meta, full }) {
  const keys = await listAllKeys(env, 'company:');
  const cands = keys.filter((k) => !k.metadata || meta(k.metadata));
  if (cands.length <= 20) {
    const recs = await Promise.all(cands.map((k) => getCompany(env, k.name.slice(8))));
    const hit = recs.find((rec) => rec && full(rec));
    if (hit) return hit;
  }
  return (await listCompanies(env)).find(full) || null;
}

// Every key under a prefix, following list() cursors, so a record past the
// first page is never silently dropped.
async function listAllKeys(env, prefix) {
  const keys = [];
  let cursor;
  do {
    const page = await env.BLUEPRINT_AUTH.list({ prefix, cursor, limit: 1000 });
    keys.push(...page.keys);
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return keys;
}

async function listCompanies(env) {
  if (_coCacheJson && (Date.now() - _coCacheAt) < CO_CACHE_MS) {
    return JSON.parse(_coCacheJson); // fresh copy; callers may mutate
  }
  const list = { keys: await listAllKeys(env, 'company:') };
  const rows = (await Promise.all(list.keys.map((k) => env.BLUEPRINT_AUTH.get(k.name).then((v) => {
    try { return JSON.parse(v); } catch { return null; }
  }).catch(() => null)))).filter(Boolean).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  _coCacheAt = Date.now();
  _coCacheJson = JSON.stringify(rows);
  return rows;
}

// ── Company number (the unified ID) ──────────────────────────────────────
// Each company carries a stable sequential `no`, shown after its name and used
// as the shared number for its estimate, discovery, and blueprint. Shipped
// blueprints keep their historical number: a company linked to a
// BLUEPRINT_REGISTRY page is anchored to that page's num; everyone else
// continues the sequence by creation order. Backfilled once (conum:v1).
function highestCompanyNo(companies) {
  return (companies || []).reduce((m, c) => Math.max(m, parseInt(c.no, 10) || 0), 0);
}
function padCompanyNo(n) {
  const v = parseInt(n, 10) || 0;
  return v > 0 ? String(v).padStart(3, '0') : '';
}
async function nextCompanyNo(env) {
  return highestCompanyNo(await listCompanies(env)) + 1;
}
let _conumV1Done = false;
async function assignCompanyNumbersV1(env) {
  if (_conumV1Done) return;
  if (await env.BLUEPRINT_AUTH.get('conum:v1')) { _conumV1Done = true; return; }
  const companies = await listCompanies(env);
  const used = new Set();
  for (const co of companies) { const n = parseInt(co.no, 10); if (n > 0) used.add(n); }
  const rest = [];
  for (const co of companies) {
    if (parseInt(co.no, 10) > 0) continue;
    const reg = co.blueprintId ? BLUEPRINT_REGISTRY.find((b) => b.id === co.blueprintId) : null;
    const regNo = reg && /^\d+$/.test(reg.num) ? parseInt(reg.num, 10) : 0;
    if (regNo && !used.has(regNo)) { co.no = regNo; used.add(regNo); await putCompany(env, co).catch(() => {}); }
    else rest.push(co);
  }
  rest.sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
  let n = 1;
  for (const co of rest) {
    while (used.has(n)) n++;
    co.no = n; used.add(n); await putCompany(env, co).catch(() => {});
  }
  await env.BLUEPRINT_AUTH.put('conum:v1', new Date().toISOString());
}

// Link a shipped bespoke blueprint to its portal company when the company was
// created without going through the draft flow (which sets the link itself).
// Idempotent: only writes when the link is missing/different. Matched by id,
// name, or store domain. `companies` is the already-listed array (mutated in
// place so the caller's response reflects the link without a re-list).
async function linkBespokeBlueprintToCompany(env, companies, blueprintId, matchers) {
  if (!BLUEPRINT_REGISTRY.some((b) => b.id === blueprintId)) return;
  const co = companies.find((c) => c && matchers.some((m) => m(c)));
  if (co && co.blueprintId !== blueprintId) {
    co.blueprintId = blueprintId;
    await putCompany(env, co).catch(() => {});
  }
}

// ── Items master list (Sales → Items) ────────────────────────────────────
// The catalog of line items an estimate is built from. Stored one per KV row
// (item:<id>); the team grows this list over time. Prices are USD ranges;
// hours are derived from a blended rate. Seeded once from the estimate template.
const ITEM_RATE = 145;
const ITEM_GROUPS = [
  { key: 'foundation',  label: 'Base build' },
  { key: 'growth',      label: 'Growth & experience' },
  { key: 'b2b',         label: 'Unified commerce' },
  { key: 'data',        label: 'Complex data migration' },
  { key: 'sys',         label: 'System integration' },
  { key: 'integration', label: 'ERP integration' },
];
const ITEM_GROUP_KEYS = ITEM_GROUPS.map((g) => g.key);
const ITEM_TYPES = ['foundation', 'module', 'integration'];

const SEED_ITEMS = [
  { group: 'foundation', type: 'foundation', rec: true, low: 18850, high: 26100, name: 'Shopify Build', desc: 'Discovery, implementation, theme styling & config, product/content migration (up to 1,000 products), app setup, QA/UAT, training & SOPs, launch + support.' },
  { group: 'growth', type: 'module', rec: true,  low: 7250, high: 10150, name: 'Tailored experience design', desc: 'Custom-designed core pages and components beyond the essential template set.' },
  { group: 'growth', type: 'module', rec: true,  low: 8700, high: 11600, name: 'Streamlined merchandising', desc: 'Large-catalog navigation, filtering, search, and discovery built for 40k+ SKUs.' },
  { group: 'growth', type: 'module', rec: false, low: 8700, high: 15950, name: 'Revenue optimization', desc: 'Conversion work, bundles, upsells, and retention mechanics wired into the theme.' },
  { group: 'growth', type: 'module', rec: true,  low: 5800, high: 8700,  name: 'SEO / GEO optimization', desc: '301 map, internal linking, schema, and structured answers for AI discovery.' },
  { group: 'b2b', type: 'module', rec: true,  low: 8700, high: 15950, name: 'B2B / B2C unified storefront', desc: 'Company accounts, catalogs, price lists, locations, net terms, and B2B checkout.' },
  { group: 'b2b', type: 'module', rec: true,  low: 4350, high: 8700,  name: 'Quote management & workflow', desc: 'Request-a-quote, sales-assisted draft orders, and approval routing.' },
  { group: 'b2b', type: 'module', rec: false, low: 5800, high: 11600, name: 'POS & counter sales', desc: 'Shopify POS at the counter, sharing one inventory and customer record.' },
  { group: 'data', type: 'module', rec: true,  low: 5800, high: 13050, name: 'Full customer & order history', desc: 'Historical customers, orders, and transactions mapped into Shopify.' },
  { group: 'data', type: 'module', rec: true,  low: 4350, high: 10150, name: 'B2B catalogs, price lists & companies', desc: 'Company profiles, contacts, locations, and per-company pricing.' },
  { group: 'data', type: 'module', rec: false, low: 6525, high: 11600, name: 'Subscription migration', desc: 'Active subscriptions, billing schedules, and payment tokens moved intact.' },
  { group: 'sys', type: 'module', rec: false, low: 7250, high: 14500, name: 'PIM integration', desc: 'Sync product data from Akeneo, Salsify, inriver, or Plytix.' },
  { group: 'sys', type: 'module', rec: false, low: 5800, high: 11600, name: 'CRM integration', desc: 'Connect Salesforce, HubSpot, or your existing CRM to storefront activity.' },
  { group: 'sys', type: 'module', rec: false, low: 8700, high: 17400, name: 'YMM fitment search', desc: 'Year / make / model fitment filtering for parts catalogs.' },
  { group: 'integration', type: 'integration', rec: false, low: 0,     high: 0,     tag: 'Manual ops',                name: 'No ERP integration', desc: 'Orders and inventory stay a manual reconciliation. Cheapest today, costliest at volume.' },
  { group: 'integration', type: 'integration', rec: false, low: 5800,  high: 11600, tag: 'Limited capability',       name: 'Native connector', desc: 'Off-the-shelf connector app configured to your data model.' },
  { group: 'integration', type: 'integration', rec: false, low: 8700,  high: 14500, tag: '$500–$2,000/mo license', name: 'iPaaS integration', desc: 'Middleware platform with prebuilt flows between Shopify and the ERP.' },
  { group: 'integration', type: 'integration', rec: true,  low: 14500, high: 26825, tag: 'No license — you own it', name: 'Uncap Connect', desc: 'Embedded Shopify app, built and deployed by Uncap. Owned software, no rental.' },
];

function normalizeItem(rec) {
  const low = Math.max(0, parseInt(rec.low, 10) || 0);
  const high = Math.max(low, parseInt(rec.high, 10) || low);
  const group = ITEM_GROUP_KEYS.includes(rec.group) ? rec.group : 'growth';
  const type = ITEM_TYPES.includes(rec.type) ? rec.type : 'module';
  return {
    id: rec.id, name: (rec.name || '').toString().slice(0, 120).trim(),
    desc: (rec.desc || '').toString().slice(0, 400).trim(),
    group, type, low, high, recommended: !!rec.recommended,
    tag: (rec.tag || '').toString().slice(0, 60).trim(),
  };
}
async function listItems(env) {
  const list = await env.BLUEPRINT_AUTH.list({ prefix: 'item:', limit: 500 });
  const rows = await Promise.all(list.keys.map((k) => env.BLUEPRINT_AUTH.get(k.name).then((v) => { try { return JSON.parse(v); } catch { return null; } }).catch(() => null)));
  const gi = (g) => { const i = ITEM_GROUP_KEYS.indexOf(g); return i === -1 ? 99 : i; };
  return rows.filter(Boolean).sort((a, b) => (gi(a.group) - gi(b.group)) || (a.name || '').localeCompare(b.name || ''));
}
let _itemsSeededDone = false;
async function seedItemsV1(env) {
  if (_itemsSeededDone) return;
  if (await env.BLUEPRINT_AUTH.get('items:seeded:v1')) { _itemsSeededDone = true; return; }
  await env.BLUEPRINT_AUTH.put('items:seeded:v1', new Date().toISOString());
  for (const s of SEED_ITEMS) {
    const id = 'itm_' + crypto.randomUUID().slice(0, 8);
    const rec = { ...normalizeItem({ ...s, recommended: s.rec }), id, createdAt: new Date().toISOString(), createdBy: 'seed' };
    await env.BLUEPRINT_AUTH.put(`item:${id}`, JSON.stringify(rec)).catch(() => {});
  }
}

async function handleAdminListItems(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  try { await seedItemsV1(env); } catch (_) { /* best-effort seed */ }
  return json(200, { ok: true, rate: ITEM_RATE, groups: ITEM_GROUPS, items: await listItems(env) });
}
async function handleAdminCreateItem(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  let body; try { body = await request.json(); } catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  if (!(body.name || '').toString().trim()) return json(400, { ok: false, error: 'Name is required' });
  const id = 'itm_' + crypto.randomUUID().slice(0, 8);
  const rec = { ...normalizeItem({ ...body, id }), createdAt: new Date().toISOString(), createdBy: sess.email };
  await env.BLUEPRINT_AUTH.put(`item:${id}`, JSON.stringify(rec));
  return json(200, { ok: true, item: rec });
}
async function handleAdminUpdateItem(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  let body; try { body = await request.json(); } catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  const raw = await env.BLUEPRINT_AUTH.get(`item:${(body.id || '').toString()}`);
  if (!raw) return json(404, { ok: false, error: 'Item not found' });
  let cur; try { cur = JSON.parse(raw); } catch { return json(404, { ok: false, error: 'Item not found' }); }
  const rec = { ...cur, ...normalizeItem({ ...cur, ...body, id: cur.id }), updatedAt: new Date().toISOString(), updatedBy: sess.email };
  await env.BLUEPRINT_AUTH.put(`item:${cur.id}`, JSON.stringify(rec));
  return json(200, { ok: true, item: rec });
}
async function handleAdminDeleteItem(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!(await adminCanDelete(env, sess.email))) return json(403, { ok: false, error: 'Only Admin or Management can delete items.' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  let body; try { body = await request.json(); } catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  await env.BLUEPRINT_AUTH.delete(`item:${(body.id || '').toString()}`).catch(() => {});
  return json(200, { ok: true });
}

// ── Per-company estimate (built from the master Items list) ───────────────
// estimate:<companyId> — a snapshot of chosen line items (so later master-list
// edits never change a sent estimate), an editable timeline, and a note. The
// client sees it under the Hub's Estimate tab once status flips to 'ready'.
const DEFAULT_TIMELINE = [
  { label: 'Discovery & design', weeks: 3 },
  { label: 'Build & configuration', weeks: 6 },
  { label: 'Data migration & QA', weeks: 3 },
  { label: 'Launch & support', weeks: 2 },
];
// Timeline is picked as a single total (weeks to launch); the recommended
// post-launch retainer is one of the managed-growth plans.
const ESTIMATE_WEEKS = [8, 12, 16, 20, 24, 28];
const GROWTH_PLANS = ['core', 'optimize', 'accelerate'];

function estimateTotals(lines) {
  let low = 0, high = 0;
  for (const l of (lines || [])) if (l && l.selected) { low += parseInt(l.low, 10) || 0; high += parseInt(l.high, 10) || 0; }
  return { low, high };
}
function normalizeEstimateLine(l) {
  const low = Math.max(0, parseInt(l.low, 10) || 0);
  const high = Math.max(low, parseInt(l.high, 10) || low);
  return {
    itemId: (l.itemId || '').toString().slice(0, 40),
    name: (l.name || '').toString().slice(0, 120).trim(),
    desc: (l.desc || '').toString().slice(0, 400).trim(),
    group: ITEM_GROUP_KEYS.includes(l.group) ? l.group : 'growth',
    type: ITEM_TYPES.includes(l.type) ? l.type : 'module',
    tag: (l.tag || '').toString().slice(0, 60).trim(),
    low, high, selected: !!l.selected,
  };
}
function normalizeTimeline(t) {
  return (Array.isArray(t) ? t : []).slice(0, 12)
    .map((r) => ({ label: (r.label || '').toString().slice(0, 80).trim(), weeks: Math.max(0, parseInt(r.weeks, 10) || 0) }))
    .filter((r) => r.label);
}
async function getEstimate(env, companyId) {
  const raw = await env.BLUEPRINT_AUTH.get(`estimate:${companyId}`);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

async function handleAdminGetEstimate(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  const companyId = (new URL(request.url).searchParams.get('companyId') || '').toString().trim().toLowerCase();
  const co = await getCompany(env, companyId);
  if (!co) return json(404, { ok: false, error: 'Company not found' });
  try { await seedItemsV1(env); } catch (_) { /* best-effort */ }
  const [estimate, master] = await Promise.all([getEstimate(env, companyId), listItems(env)]);
  return json(200, {
    ok: true, estimate,
    master, groups: ITEM_GROUPS, rate: ITEM_RATE,
    defaultTimeline: DEFAULT_TIMELINE, company: { id: co.id, name: co.name },
  });
}
async function handleAdminSaveEstimate(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  let body; try { body = await request.json(); } catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  const companyId = (body.companyId || '').toString().trim().toLowerCase();
  const co = await getCompany(env, companyId);
  if (!co) return json(404, { ok: false, error: 'Company not found' });
  const status = body.status === 'ready' ? 'ready' : 'draft';
  const prev = await getEstimate(env, companyId);
  const rec = {
    companyId, status,
    lines: (Array.isArray(body.lines) ? body.lines : []).map(normalizeEstimateLine),
    timeline: normalizeTimeline(body.timeline),
    weeks: ESTIMATE_WEEKS.includes(parseInt(body.weeks, 10)) ? parseInt(body.weeks, 10) : 16,
    growthPlan: GROWTH_PLANS.includes(body.growthPlan) ? body.growthPlan : 'optimize',
    title: (body.title || '').toString().slice(0, 120).trim(),
    note: (body.note || '').toString().slice(0, 2000).trim(),
    createdAt: (prev && prev.createdAt) || new Date().toISOString(),
    updatedAt: new Date().toISOString(), updatedBy: sess.email,
  };
  await env.BLUEPRINT_AUTH.put(`estimate:${companyId}`, JSON.stringify(rec));
  // Light up the company so the profile tile + Hub tab reflect it.
  if (!co.hasEstimate || co.estimateReady !== (status === 'ready')) {
    co.hasEstimate = true; co.estimateReady = status === 'ready';
    await putCompany(env, co).catch(() => {});
  }
  return json(200, { ok: true, estimate: rec, totals: estimateTotals(rec.lines) });
}
async function handleAdminDeleteEstimate(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!(await adminCanDelete(env, sess.email))) return json(403, { ok: false, error: 'Only Admin or Management can delete estimates.' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  let body; try { body = await request.json(); } catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  const companyId = (body.companyId || '').toString().trim().toLowerCase();
  await env.BLUEPRINT_AUTH.delete(`estimate:${companyId}`).catch(() => {});
  const co = await getCompany(env, companyId);
  if (co && co.hasEstimate) { co.hasEstimate = false; co.estimateReady = false; await putCompany(env, co).catch(() => {}); }
  return json(200, { ok: true });
}

// Whether the hub should show the estimate (framed one-pager at
// /<id>/estimate/app). The full payload is served separately by
// handleEstimateContent; the portal `me` only needs the ready signal.
function estimateForPortal(est) {
  if (!est || est.status !== 'ready') return null;
  return { ready: true };
}

// Build the full client-facing estimate payload for the one-pager renderer
// (public/estimate-template). Dynamic data comes from the estimate record; the
// page supplies the standard presentation scaffolding (group blurbs, foundation
// checklist, growth plans, gantt).
const EST_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function buildEstimateContent(est, co) {
  const lines = est.lines || [];
  const foundationLine = lines.find((l) => l.type === 'foundation');
  const foundation = foundationLine ? { low: foundationLine.low, high: foundationLine.high } : { low: 18850, high: 26100 };
  const groups = ITEM_GROUPS
    .filter((g) => g.key !== 'foundation' && g.key !== 'integration')
    .map((g) => ({
      key: g.key, title: g.label,
      modules: lines.filter((l) => l.group === g.key && l.type === 'module')
        .map((l) => ({ id: l.itemId || l.name, name: l.name, desc: l.desc, low: l.low, high: l.high, preselected: !!l.selected })),
    }))
    .filter((g) => g.modules.length);
  const integrations = lines.filter((l) => l.type === 'integration')
    .map((l) => ({ id: l.itemId || l.name, name: l.name, desc: l.desc, tag: l.tag, low: l.low, high: l.high, preselected: !!l.selected }));
  const weeks = est.weeks || (est.timeline || []).reduce((a, r) => a + (parseInt(r.weeks, 10) || 0), 0) || 14;
  const valid = new Date(Date.now() + 30 * 86400000);
  const validThrough = `${EST_MONTHS[valid.getUTCMonth()]} ${valid.getUTCDate()}, ${valid.getUTCFullYear()}`;
  return {
    ok: true,
    clientName: est.clientName || co.name || 'Your team',
    estimateLabel: padCompanyNo(co.no) ? `ESTIMATE ${padCompanyNo(co.no)}` : 'ESTIMATE',
    preparedBy: est.preparedBy || 'Denis Dyli, Principal',
    validThrough,
    foundation, groups, integrations, weeks,
    growthPlan: est.growthPlan || 'optimize',
    title: est.title || '',
    note: est.note || '',
    approved: !!co.estimateApproved,
  };
}
async function handleEstimateContent(request, env) {
  const cid = (new URL(request.url).searchParams.get('company') || '').toString().trim().toLowerCase();
  // Authorize like the hub: the company's own portal session, or an approved admin.
  const sess = await getPortalSession(request, env);
  const co = await getCompany(env, cid);
  if (!co) return json(404, { ok: false, error: 'Company not found' });
  let isAdmin = false;
  const portalOk = sess && sess.companyId === cid && !co.declined && companyEmails(co).includes(sess.email);
  if (!portalOk) {
    const admin = await getAdminSession(request, env);
    if (admin && (await adminIsApproved(env, admin.email))) isAdmin = true;
    else return json(401, { ok: false, error: 'Not signed in' });
  }
  if (co.declined && !isAdmin) return json(403, { ok: false, error: 'Hub access is disabled.' });
  const est = await getEstimate(env, cid);
  if (!est || (est.status !== 'ready' && !isAdmin)) return json(404, { ok: false, error: 'No estimate yet' });
  return json(200, buildEstimateContent(est, co));
}

// POST /api/estimate/approve — the client approves the estimate and asks to
// schedule discovery. Records the approval on the company (so the CRM board
// reflects it) and emails the Uncap team. Authorized like handleEstimateContent:
// the company's own portal session, or an approved admin acting on its behalf.
async function handleEstimateApprove(request, env, ctx) {
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  let body = {}; try { body = await request.json(); } catch { /* body optional */ }
  const fresh = await getFreshPortalSession(request, env);
  let cid = '', who = '', email = '', isAdmin = false;
  if (fresh) {
    cid = fresh.co.id; email = fresh.sess.email || ''; who = fresh.sess.name || email || 'A contact';
  } else {
    const admin = await getAdminSession(request, env);
    if (admin && (await adminIsApproved(env, admin.email))) {
      isAdmin = true; cid = (body.company || '').toString().trim().toLowerCase();
      email = admin.email; who = admin.email;
    } else {
      return json(401, { ok: false, error: 'Not signed in' });
    }
  }
  const co = await getCompany(env, cid);
  if (!co) return json(404, { ok: false, error: 'Company not found' });
  if (co.declined && !isAdmin) return json(403, { ok: false, error: 'Hub access is disabled.' });
  const est = await getEstimate(env, cid);
  if (!est || est.status !== 'ready') return json(404, { ok: false, error: 'No estimate yet' });

  // Idempotent: an already-approved estimate returns ok without re-writing
  // or re-emailing, so a client can't flood the inbox by re-clicking.
  if (co.estimateApproved) return json(200, { ok: true, already: true });

  const approvedAt = new Date().toISOString();
  co.estimateApproved = true;
  co.estimateApprovedAt = approvedAt;
  co.estimateApprovedBy = email || who;
  await putCompany(env, co).catch(() => {});

  // Best-effort rollup, mirroring bpsigned: — cheap single-key read for lists.
  const rollup = env.BLUEPRINT_AUTH.put(`estapproved:${cid}`, JSON.stringify({ at: approvedAt, by: email || who })).catch(() => {});
  if (ctx && ctx.waitUntil) ctx.waitUntil(rollup);

  try { await logActivity(env, ctx, { type: 'approved', entity: 'estimate', id: cid, name: co.name || cid, actor: email || who, detail: 'Wants to schedule discovery' }); } catch (_) { /* best-effort */ }

  const totals = estimateTotals(est.lines);
  const safeWho = stripHeaderValue(who).slice(0, 200);
  const subject = `[Estimate] ${stripHeaderValue(co.name || cid).slice(0, 120)} APPROVED by ${safeWho} - wants to schedule discovery`;
  const text =
    `Estimate approved for ${co.name || cid} (/${cid}/estimate).\n\n` +
    `Approved by: ${who}\n` +
    `Email:       ${email}\n` +
    `Range:       $${(totals.low || 0).toLocaleString('en-US')} - $${(totals.high || 0).toLocaleString('en-US')}\n` +
    `Time:        ${approvedAt}\n\n` +
    `Next step: reach out to schedule the Discovery Deep Dive.\n`;

  try {
    await notifyAdmin(env, { subject, text });
    return json(200, { ok: true });
  } catch (err) {
    // Approval is already persisted; a failed email is a soft warning.
    return json(200, { ok: true, emailError: err.message || 'send failed' });
  }
}

// POST /api/admin/company/decline — move a company into (or out of) the
// Declined stage. Declined companies are fully cut off from the Hub: their
// contacts can't sign in, existing sessions are denied, and estimates,
// discoveries, and blueprints all become unreachable (enforced in
// findCompanyByEmail, handlePortalMe, handlePortalFile, and handleAdminBpToken).
async function handleAdminCompanyDecline(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  let body;
  try { body = await request.json(); } catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  const rec = await getCompany(env, body.id);
  if (!rec) return json(404, { ok: false, error: 'Company not found' });
  const declined = body.declined !== false;
  rec.declined = declined;
  await putCompany(env, rec);
  await logActivity(env, null, { type: declined ? 'deleted' : 'status', entity: 'company', id: rec.id, name: rec.name, actor: sess.email, detail: declined ? 'Declined — Hub access disabled' : 'Restored to pipeline — Hub access re-enabled' }, request);
  return json(200, { ok: true, declined });
}

// GET /api/admin/pipeline — the Sales CRM board. Returns every company placed
// into a stage (estimate → discovery → blueprint → signed) with
// the data each card shows: lead contact, discovery status, blueprint number +
// signed state, and quick-links. Stage is the furthest artifact that exists.
// Project value shown on pipeline cards, read from the blueprint page itself:
// its installment schedule (the `amount: '$…'` entries) sums to the project
// price, so the card always matches the proposal the client sees. Pages only
// change on deploy, so each isolate memoizes the result per page folder.
const _bpValueMemo = new Map();
async function blueprintPageValue(env, dir) {
  if (_bpValueMemo.has(dir)) return _bpValueMemo.get(dir);
  let value = '';
  try {
    const resp = await env.ASSETS.fetch(new Request(`https://${GO_HOST}/${dir}/components/blueprint/BlueprintSections.jsx`));
    if (resp.ok) {
      const total = [...(await resp.text()).matchAll(/amount:\s*'\$([\d,]+)'/g)].reduce((t, m) => t + parseInt(m[1].replace(/,/g, ''), 10), 0);
      if (total > 0) value = '$' + total.toLocaleString('en-US');
    }
  } catch { /* no value */ }
  _bpValueMemo.set(dir, value);
  return value;
}

async function handleAdminPipeline(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  try { await assignCompanyNumbersV1(env); } catch (_) { /* numbering is best-effort */ }
  // Draft summaries come from one list() (KV metadata) instead of a read per
  // company; a draft written before summaries existed is read in full.
  const [companies, draftKeys] = await Promise.all([listCompanies(env), listAllKeys(env, 'bp:')]);
  const draftSummaries = new Map(draftKeys.filter((k) => k.metadata).map((k) => [k.name.slice(3), k.metadata]));
  // Enrich every company concurrently: sequential KV reads over dozens of
  // companies is what made this page crawl.
  const out = await Promise.all(companies.map(async (co) => {
    const [discovery, blueprint, estimate] = await Promise.all([
      (async () => {
        if (!co.discoveryHandle) return null;
        const disc = await getDiscoveryByHandle(env, co.discoveryHandle).catch(() => null);
        // A linked handle means discovery has at least started, even if the
        // record read hiccups.
        return { handle: (disc && disc.handle) || co.discoveryHandle, status: (disc && disc.status) || 'new', url: `/${co.id}/discovery` };
      })(),
      (async () => {
        if (!co.blueprintId) return null;
        const clean = normalizeBlueprintId(co.blueprintId);
        const reg = BLUEPRINT_REGISTRY.find((b) => b.id === clean);
        // Surface the blueprint's assigned dollar value (content.investment.total)
        // on the card. Templated blueprints must be ready to count; registry
        // (bespoke) pages are always viewable, but still show a value if their
        // content record carries one.
        const summary = draftSummaries.get(clean);
        const [draft, signedRaw] = await Promise.all([
          summary ? draftFromMeta(clean, summary) : blueprintDraft(env, clean).catch(() => null),
          env.BLUEPRINT_AUTH.get(`bpsigned:${clean}`),
        ]);
        // Template blueprints show from creation (admins publish them), with a
        // draft flag until they're live to the client.
        const tpl = !!templateEntry(draft);
        if (!reg && !tpl && !(draft && draft.content && draft.content.status === 'ready')) return null;
        const page = reg || templateEntry(draft);
        const pageValue = page ? await blueprintPageValue(env, page.dir) : '';
        const value = pageValue || (draft && draft.content && draft.content.investment && draft.content.investment.total) || '';
        return { id: co.blueprintId, num: reg ? reg.num : (tpl ? padCompanyNo(co.no) : ''), signed: !!signedRaw, value, draft: tpl && !draft.ready, url: `/blueprint/${co.blueprintId}/`, createdBy: (draft && draft.createdBy) || '' };
      })(),
      (async () => {
        if (!co.hasEstimate) return null;
        const est = await getEstimate(env, co.id).catch(() => null);
        const t = est ? estimateTotals(est.lines) : { low: 0, high: 0 };
        return { sent: !!co.estimateReady, low: t.low, high: t.high };
      })(),
    ]);
    const stage = co.declined ? 'declined'
      : (blueprint && blueprint.signed) ? 'signed'
      : blueprint ? 'blueprint'
      : discovery ? 'discovery'
      : 'estimate';
    return {
      id: co.id, no: parseInt(co.no, 10) || null, name: co.name || co.id, hasLogo: !!co.hasLogo, updatedAt: co.updatedAt || '', declined: !!co.declined,
      leadContact: co.leadContact ? { name: co.leadContact.name || '', email: co.leadContact.email || '', title: co.leadContact.title || '' } : null,
      stage, estimate, discovery, blueprint,
    };
  }));
  // Blueprint creator names for the cards (one read per distinct teammate).
  const names = await adminNames(env, out.map((c) => c.blueprint && c.blueprint.createdBy));
  for (const c of out) {
    if (!c.blueprint) continue;
    c.blueprint.createdByName = names.get((c.blueprint.createdBy || '').toLowerCase()) || '';
    delete c.blueprint.createdBy;
  }
  return json(200, { ok: true, companies: out });
}

async function handleAdminListCompanies(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  try { await migrateCompaniesV1(env); } catch (_) { /* migration is best-effort */ }
  try { await assignCompanyNumbersV1(env); } catch (_) { /* numbering is best-effort */ }
  const companies = await listCompanies(env);
  try {
    await linkBespokeBlueprintToCompany(env, companies, 'trusty-cook', [
      (c) => c.id === 'trusty-cook' || c.id === 'trustycook',
      (c) => /trusty[\s-]?cook/i.test(c.name || ''),
      (c) => /trustycook/i.test(c.storeUrl || ''),
    ]);
    await linkBespokeBlueprintToCompany(env, companies, 'qpfeed', [
      (c) => c.id === 'qpfeed' || c.id === 'qp-feed',
      (c) => /qp[\s-]?feed/i.test(c.name || ''),
      (c) => /qpfeed/i.test(c.storeUrl || ''),
    ]);
  } catch (_) { /* best-effort link */ }
  return json(200, { ok: true, companies });
}

async function handleAdminCreateCompany(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  let body;
  try { body = await request.json(); } catch { return json(400, { ok: false, error: 'Invalid JSON' }); }

  const fields = companyFieldsFrom(body);
  if (!fields.name) return json(400, { ok: false, error: 'Company name is required' });

  // One company per Attio record / website: re-adding one already in the
  // portal used to mint a silent "<id>-2" duplicate.
  const host = (u) => (u || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#:]/)[0];
  const dup = (await listCompanies(env)).find((c) =>
    (fields.attioCompanyId && c.attioCompanyId === fields.attioCompanyId) ||
    (host(fields.storeUrl) && host(c.storeUrl) === host(fields.storeUrl)));
  if (dup) return json(409, { ok: false, existingId: dup.id, error: `${dup.name || dup.id} is already in the portal (go.uncap.com/admin/company/${dup.id}).` });

  // The company folder follows the store domain: companyname.com →
  // go.uncap.com/companyname/. Name is only the fallback when no domain.
  const base = fields.storeUrl
    ? discoveryHandleFromWebsite(fields.storeUrl, fields.name)
    : companySlug(fields.name);
  const id = await uniqueCompanyId(env, base);
  const rec = {
    id, ...fields,
    no: await nextCompanyNo(env),
    hasLogo: false, files: [],
    discoveryHandle: '', blueprintId: '',
    createdAt: new Date().toISOString(), createdBy: sess.email,
  };
  const logo = sanitizeLogo(body.logo);
  if (logo) {
    await env.BLUEPRINT_AUTH.put(`cologo:${id}`, JSON.stringify(logo));
    rec.hasLogo = true;
  }
  await putCompany(env, rec);
  await logActivity(env, null, { type: 'created', entity: 'company', id, name: rec.name, actor: sess.email, detail: 'Company added to portal' }, request);
  return json(200, { ok: true, company: rec });
}

// GET /api/admin/company?id=<id> — one company, read straight from its KV key.
// The profile page uses this instead of scanning the (few-second cached) list,
// so a just-created company resolves immediately rather than 404ing on stale
// cache before it propagates.
async function handleAdminGetCompany(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  const id = new URL(request.url).searchParams.get('id') || '';
  let rec = await getCompany(env, id);
  if (!rec) return json(404, { ok: false, error: 'Company not found' });
  // Self-heal: adopt a shipped registry page registered under this company's
  // folder id (no-op when already linked), so opening the profile makes the
  // bespoke blueprint part of the company record.
  rec = await adoptRegistryBlueprint(env, rec);
  // Relink this company's own Template blueprint if a profile save dropped
  // the link (deleting a blueprint purges bp:<id>, so this never revives one).
  if (!rec.blueprintId) {
    const draft = await blueprintDraft(env, rec.id);
    if (templateEntry(draft) && draft.companyId === rec.id) { rec.blueprintId = draft.id; await putCompany(env, rec); }
  }
  return json(200, { ok: true, company: rec });
}

// GET /api/admin/company/activity?id=<companyId> — everything the company's
// invited portal team (its contacts) has done, pulled from the shared activity
// log by matching the actor email to a contact email. Portal sign-ins, discovery
// progress, estimate approvals, and blueprint signatures all land here.
async function handleAdminCompanyActivity(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  const co = await getCompany(env, new URL(request.url).searchParams.get('id') || '');
  if (!co) return json(404, { ok: false, error: 'Company not found' });

  const emails = new Set(
    [co.leadContact, ...(co.contacts || [])]
      .map((c) => ((c && c.email) || '').trim().toLowerCase())
      .filter(Boolean)
  );
  if (!emails.size) return json(200, { ok: true, events: [] });

  const events = (await readActivity(env, 1000)).filter((e) => emails.has((e.actor || '').trim().toLowerCase()));
  events.sort((a, b) => new Date(b.ts || 0) - new Date(a.ts || 0));
  return json(200, { ok: true, events: events.slice(0, 200) });
}

async function handleAdminUpdateCompany(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  let body;
  try { body = await request.json(); } catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  const rec = await getCompany(env, body.id);
  if (!rec) return json(404, { ok: false, error: 'Company not found' });

  const fields = companyFieldsFrom(body);
  if (!fields.name) return json(400, { ok: false, error: 'Company name is required' });
  Object.assign(rec, fields);

  // Logo: pass logo:{type,data} to replace, logo:null leaves as-is,
  // removeLogo:true clears it.
  const logo = sanitizeLogo(body.logo);
  if (logo) {
    await env.BLUEPRINT_AUTH.put(`cologo:${rec.id}`, JSON.stringify(logo));
    rec.hasLogo = true;
  } else if (body.removeLogo === true) {
    await env.BLUEPRINT_AUTH.delete(`cologo:${rec.id}`).catch(() => {});
    rec.hasLogo = false;
  }
  // Optional links to the company's discovery/blueprint, admin-managed.
  if (typeof body.discoveryHandle === 'string') rec.discoveryHandle = body.discoveryHandle.trim().toLowerCase().slice(0, 60);
  if (typeof body.blueprintId === 'string') rec.blueprintId = normalizeBlueprintId(body.blueprintId) === 'unknown' && body.blueprintId.trim() === '' ? '' : body.blueprintId.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 60);

  await putCompany(env, rec);
  await logActivity(env, null, { type: 'disc-update', entity: 'company', id: rec.id, name: rec.name, actor: sess.email, detail: 'Company profile updated' }, request);
  return json(200, { ok: true, company: rec });
}

async function handleAdminDeleteCompany(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!(await adminCanDelete(env, sess.email))) return json(403, { ok: false, error: 'Only Admin or Management can delete companies.' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  let body;
  try { body = await request.json(); } catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  const rec = await getCompany(env, body.id);
  if (!rec) return json(404, { ok: false, error: 'Company not found' });
  await env.BLUEPRINT_AUTH.delete(`company:${rec.id}`).catch(() => {});
  await env.BLUEPRINT_AUTH.delete(`cologo:${rec.id}`).catch(() => {});
  for (const f of rec.files || []) {
    await env.BLUEPRINT_AUTH.delete(`cofile:${rec.id}:${f.fid}`).catch(() => {});
  }
  await bustPipelineCache(env);
  await logActivity(env, null, { type: 'deleted', entity: 'company', id: rec.id, name: rec.name, actor: sess.email, detail: 'Company removed from portal' }, request);
  return json(200, { ok: true });
}

// Upload one file onto a company. kind: rfp | brief | doc — rfp and brief
// are single-slot (a new upload replaces the old one), docs accumulate.
async function handleAdminCompanyFileUpload(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  let body;
  try { body = await request.json(); } catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  const rec = await getCompany(env, body.id);
  if (!rec) return json(404, { ok: false, error: 'Company not found' });

  const kind = COMPANY_FILE_KINDS.includes(body.kind) ? body.kind : 'doc';
  const name = (body.name || 'document').toString().trim().slice(0, 160) || 'document';
  const ct = (body.type || 'application/octet-stream').toString().slice(0, 120);
  const data = (body.data || '').toString();
  if (!data || data.length > 14_000_000 || !/^[A-Za-z0-9+/=]+$/.test(data)) {
    return json(400, { ok: false, error: 'File must be under 10 MB.' });
  }
  rec.files = Array.isArray(rec.files) ? rec.files : [];
  if (rec.files.length >= COMPANY_MAX_FILES && kind === 'doc') {
    return json(400, { ok: false, error: 'File limit reached for this company.' });
  }

  // Single-slot kinds replace their predecessor.
  if (kind !== 'doc') {
    for (const f of rec.files.filter((f) => f.kind === kind)) {
      await env.BLUEPRINT_AUTH.delete(`cofile:${rec.id}:${f.fid}`).catch(() => {});
    }
    rec.files = rec.files.filter((f) => f.kind !== kind);
  }

  const fid = genToken().slice(0, 16);
  await env.BLUEPRINT_AUTH.put(`cofile:${rec.id}:${fid}`, JSON.stringify({ ct, name, data }));
  rec.files.push({ fid, kind, name, ct, size: Math.round(data.length * 3 / 4), at: new Date().toISOString() });
  await putCompany(env, rec);
  return json(200, { ok: true, company: rec });
}

async function handleAdminCompanyFileDelete(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return json(401, { ok: false, error: 'Not signed in' });
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  let body;
  try { body = await request.json(); } catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  const rec = await getCompany(env, body.id);
  if (!rec) return json(404, { ok: false, error: 'Company not found' });
  if (!(await adminCanDelete(env, sess.email))) return json(403, { ok: false, error: 'Only Admin or Management can delete files.' });
  const fid = (body.fid || '').toString();
  await env.BLUEPRINT_AUTH.delete(`cofile:${rec.id}:${fid}`).catch(() => {});
  rec.files = (rec.files || []).filter((f) => f.fid !== fid);
  await putCompany(env, rec);
  return json(200, { ok: true, company: rec });
}

function companyFileResponse(stored) {
  let payload;
  try { payload = JSON.parse(stored); } catch { return new Response('Not found', { status: 404 }); }
  let bytes;
  try { bytes = b64ToBytes(payload.data); } catch { return new Response('Not found', { status: 404 }); }
  const safeName = (payload.name || 'document').replace(/[^\w.\- ]+/g, '_');
  return new Response(bytes, {
    headers: {
      'content-type': payload.ct || 'application/octet-stream',
      'content-disposition': `attachment; filename="${safeName}"`,
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'",
    },
  });
}

async function handleAdminCompanyFileGet(request, env) {
  const sess = await getAdminSession(request, env);
  if (!sess) return new Response('Not signed in', { status: 401 });
  const url = new URL(request.url);
  const rec = await getCompany(env, url.searchParams.get('id'));
  const fid = (url.searchParams.get('fid') || '').toString();
  if (!rec || !(rec.files || []).some((f) => f.fid === fid)) return new Response('Not found', { status: 404 });
  const stored = await env.BLUEPRINT_AUTH.get(`cofile:${rec.id}:${fid}`);
  if (!stored) return new Response('Not found', { status: 404 });
  return companyFileResponse(stored);
}

// Public logo by company id, CSP-locked like the discovery logo.

// Wrap a logo-style handler with the Cache API: worker-generated responses
// are never edge-cached on their own, so repeats re-read KV and re-decode
// base64 every time. Cached copy honors the handler's cache-control (1h);
// logo changes show up within that hour, same as the old browser-only TTL.
async function cachedImage(request, ctx, compute) {
  const cache = caches.default;
  // Normalize the cache key to the identifying params only, so junk query
  // strings can't each force an uncached compute (KV read + base64 decode).
  const u = new URL(request.url);
  const id = u.searchParams.get('id') || '';
  const handle = u.searchParams.get('handle') || '';
  const keyUrl = new URL(u.origin + u.pathname);
  if (id) keyUrl.searchParams.set('id', id);
  if (handle) keyUrl.searchParams.set('handle', handle);
  const cacheKey = new Request(keyUrl.toString(), { method: 'GET' });
  const hit = await cache.match(cacheKey).catch(() => null);
  if (hit) return hit;
  const resp = await compute();
  if (resp.status === 200 && ctx && ctx.waitUntil) {
    ctx.waitUntil(cache.put(cacheKey, resp.clone()).catch(() => {}));
  }
  return resp;
}

async function handleCompanyLogo(request, env) {
  const url = new URL(request.url);
  const rec = await getCompany(env, url.searchParams.get('id'));
  if (!rec || !rec.hasLogo) return new Response('Not found', { status: 404 });
  const raw = await env.BLUEPRINT_AUTH.get(`cologo:${rec.id}`);
  if (!raw) return new Response('Not found', { status: 404 });
  let logo;
  try { logo = JSON.parse(raw); } catch { return new Response('Not found', { status: 404 }); }
  let bytes;
  try { bytes = b64ToBytes(logo.data); } catch { return new Response('Not found', { status: 404 }); }
  return new Response(bytes, {
    headers: {
      'content-type': logo.ct,
      'cache-control': 'public, max-age=3600',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'",
    },
  });
}

// ── Customer portal auth: passwordless, portal-wide ──────────────────────
// Any contact on any portal company signs in at go.uncap.com with just
// their email: we find their company, send a 6-digit code, and mint a
// cookie session bound to that company. View + signature only.

function companyEmails(rec) {
  const out = [];
  if (rec.leadContact && rec.leadContact.email) out.push(rec.leadContact.email);
  for (const c of rec.contacts || []) if (c.email) out.push(c.email);
  return out;
}

async function findCompanyByEmail(env, email) {
  // Declined companies are cut off from the Hub: their contacts can't sign in.
  return findCompanyBy(env, {
    // A summary without emails (too many contacts to fit) can't rule it out.
    meta: (m) => !m.x && (!m.em || m.em.includes(email)),
    full: (c) => !c.declined && companyEmails(c).includes(email),
  });
}

function portalContactName(rec, email) {
  if (rec.leadContact && rec.leadContact.email === email) return rec.leadContact.name || '';
  const c = (rec.contacts || []).find((x) => x.email === email);
  return (c && c.name) || '';
}

async function handlePortalRequestCode(request, env) {
  let body;
  try { body = await request.json(); } catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  const emailRaw = (body.email || '').toString().trim();
  if (!emailRaw || emailRaw.length > 254 || !EMAIL_RE.test(emailRaw)) return json(400, { ok: false, error: 'Enter a valid email' });
  const email = emailRaw.toLowerCase();

  {
    // IP first and sequentially: once an address is over its limit no new
    // per-email counter keys get written on its behalf.
    const ip = clientIp(request);
    if (!memoryLimit(`pocode:${ip}`, 10, 15 * 60)) return json(429, { ok: false, error: 'Too many code requests. Wait a few minutes and try again.' });
    if (ip && !(await rateLimit(env, `pocode:ip:${ip}`, 10, 15 * 60))) {
      return json(429, { ok: false, error: 'Too many code requests. Wait a few minutes and try again.' });
    }
    const okEmail = await rateLimit(env, `pocode:rl:${encodeURIComponent(email)}`, 3, 15 * 60);
    const okDay = await rateLimit(env, `pocode:day:${encodeURIComponent(email)}`, 10, 24 * 60 * 60);
    if (!okEmail || !okDay) return json(429, { ok: false, error: 'Too many code requests. Wait a few minutes and try again.' });
  }

  const company = await findCompanyByEmail(env, email);
  if (!company) {
    // Same response as success: never confirm which emails have access.
    return json(200, { ok: true });
  }
  const code = genCode();
  await env.BLUEPRINT_AUTH.put(`pocode:${encodeURIComponent(email)}`, code, { expirationTtl: CODE_TTL_SECONDS });
  await env.BLUEPRINT_AUTH.delete(`potries:${encodeURIComponent(email)}`).catch(() => {});
  try {
    await sendCodeEmail(env, { to: email, code, label: 'Hub' });
  } catch (err) {
    console.error('portal sendCodeEmail failed:', err && err.message);
    return json(502, { ok: false, error: 'Could not send the code right now. Try again shortly.' });
  }
  return json(200, { ok: true });
}

async function handlePortalVerify(request, env, ctx) {
  let body;
  try { body = await request.json(); } catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  const email = (body.email || '').toString().trim().toLowerCase();
  const code = (body.code || '').toString().trim();
  if (!email || !code) return json(400, { ok: false, error: 'Enter your code' });
  if (email.length > 254 || !EMAIL_RE.test(email)) return json(400, { ok: false, error: 'Enter a valid email' });

  const ip = clientIp(request);
  if (!memoryLimit(`poverify:${ip}`, 20, 10 * 60) || !memoryLimit(`poverify:em:${email}`, 10, 10 * 60)) {
    return json(429, { ok: false, error: 'Too many attempts. Wait a few minutes and try again.' });
  }
  if (ip && !(await rateLimit(env, `poverify:${ip}`, 20, 10 * 60, { strict: true }))) {
    return json(429, { ok: false, error: 'Too many attempts. Wait a few minutes and try again.' });
  }
  if (!(await rateLimit(env, `poverify:em:${encodeURIComponent(email)}`, 10, 10 * 60, { strict: true }))) {
    return json(429, { ok: false, error: 'Too many attempts. Wait a few minutes and try again.' });
  }
  const lockKey = `polock:${encodeURIComponent(email)}`;
  if (await env.BLUEPRINT_AUTH.get(lockKey).catch(() => '1')) {
    return json(429, { ok: false, error: 'Too many attempts. Request a new code in a few minutes.' });
  }
  const key = `pocode:${encodeURIComponent(email)}`;
  const triesKey = `potries:${encodeURIComponent(email)}`;
  const stored = await env.BLUEPRINT_AUTH.get(key);
  if (!stored || !timingSafeEqual(stored, code)) {
    const tries = (parseInt(await env.BLUEPRINT_AUTH.get(triesKey), 10) || 0) + 1;
    if (stored && tries >= MAX_CODE_ATTEMPTS) {
      await env.BLUEPRINT_AUTH.delete(key).catch(() => {});
      await env.BLUEPRINT_AUTH.delete(triesKey).catch(() => {});
      await env.BLUEPRINT_AUTH.put(lockKey, '1', { expirationTtl: 15 * 60 }).catch(() => {});
    } else {
      await env.BLUEPRINT_AUTH.put(triesKey, String(tries), { expirationTtl: CODE_TTL_SECONDS }).catch(() => {});
    }
    return json(401, { ok: false, error: 'Invalid or expired code. Request a new one if needed.' });
  }
  const company = await findCompanyByEmail(env, email);
  if (!company) return json(403, { ok: false, error: 'No portal access for this email.' });
  await env.BLUEPRINT_AUTH.delete(key);
  await env.BLUEPRINT_AUTH.delete(triesKey).catch(() => {});

  const token = genToken();
  const name = portalContactName(company, email);
  await env.BLUEPRINT_AUTH.put(
    `portal_session:${token}`,
    JSON.stringify({ email, name, companyId: company.id, ts: Date.now() }),
    { expirationTtl: PORTAL_SESSION_TTL_SECONDS }
  );
  await logActivity(env, ctx, { type: 'view', entity: 'company', id: company.id, name: company.name, actor: email, detail: 'Portal sign-in' }, request);
  return withSecurityHeaders(new Response(JSON.stringify({ ok: true, name }), {
    status: 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'set-cookie': `${PORTAL_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${PORTAL_SESSION_TTL_SECONDS}`,
    },
  }));
}

async function getPortalSession(request, env) {
  const token = getCookie(request, PORTAL_COOKIE);
  if (!/^[a-f0-9]{48}$/.test(token)) return null;
  const raw = await env.BLUEPRINT_AUTH.get(`portal_session:${token}`);
  if (!raw) return null;
  try { return { token, ...JSON.parse(raw) }; } catch { return null; }
}

// Everything the signed-in customer's portal needs in one call: their
// company profile, contacts, files (meta only), and where discovery and
// blueprint stand. View-only by design.
async function handlePortalMe(request, env) {
  const sess = await getPortalSession(request, env);
  let rec, viewer, preview = false;
  if (sess) {
    rec = await getCompany(env, sess.companyId);
    if (!rec) return json(401, { ok: false, error: 'No portal access' });
    if (rec.declined) return json(403, { ok: false, error: 'Hub access is disabled.' });
    // A contact removed from the company loses Hub access immediately,
    // instead of riding out the 7-day cookie.
    if (!companyEmails(rec).includes(sess.email)) return json(401, { ok: false, error: 'No portal access' });
    viewer = { email: sess.email, name: sess.name || '' };
  } else {
    // Admin preview: an approved Uncap admin can view any company's hub exactly
    // as the customer sees it, without a portal session — the same courtesy the
    // blueprint pages already extend via /api/admin/bp-token. Requires the
    // ?company=<id> the hub shell passes from the URL folder.
    const admin = await getAdminSession(request, env);
    if (!admin || !(await adminIsApproved(env, admin.email))) {
      return json(401, { ok: false, error: 'Not signed in' });
    }
    const cid = (new URL(request.url).searchParams.get('company') || '').toString().trim().toLowerCase();
    rec = await getCompany(env, cid);
    if (!rec) return json(404, { ok: false, error: 'Company not found' });
    viewer = { email: admin.email, name: admin.name || '' };
    preview = true;
  }

  // Effective blueprint id: the linked draft slug when it's shipped in the
  // registry, else the company folder id when a registry page uses it (same
  // fallback as the page routes), else the draft slug. Keeps the Hub tab,
  // viewability, and the bpsigned rollup aligned with the page actually served.
  const bpRegDirect = rec.blueprintId && BLUEPRINT_REGISTRY.some((b) => b.id === rec.blueprintId);
  const bpRegByCompany = !bpRegDirect && BLUEPRINT_REGISTRY.some((b) => b.id === rec.id);
  const bpId = bpRegDirect ? rec.blueprintId : (bpRegByCompany ? rec.id : (rec.blueprintId || ''));

  // These four reads depend only on `rec`, not on each other, so fetch them in
  // one parallel batch instead of four serial KV round-trips (this is the
  // highest-traffic customer request).
  const [disc, bpViewable, signedRaw, estRec] = await Promise.all([
    rec.discoveryHandle ? getDiscoveryByHandle(env, rec.discoveryHandle) : Promise.resolve(null),
    bpId ? blueprintIsViewable(env, bpId) : Promise.resolve(false),
    bpId ? env.BLUEPRINT_AUTH.get(`bpsigned:${bpId}`) : Promise.resolve(null),
    rec.hasEstimate ? getEstimate(env, rec.id) : Promise.resolve(null),
  ]);
  const discovery = disc ? { handle: disc.handle, status: disc.status || 'new', url: `/${rec.id}/discovery` } : null;
  const blueprint = (bpId && bpViewable) ? { id: bpId, url: `/${rec.id}/blueprint` } : null;
  // `signed` drives the hub's "Onboarding" sales-process stage.
  const signed = !!signedRaw;
  const estimate = rec.hasEstimate ? estimateForPortal(estRec) : null;
  return json(200, {
    ok: true,
    preview,
    signed,
    estimate,
    email: viewer.email,
    name: viewer.name || '',
    company: {
      id: rec.id, name: rec.name, storeUrl: rec.storeUrl, address: rec.address,
      description: rec.description, platform: rec.platform, erp: rec.erp,
      palette: rec.palette || null, hasLogo: !!rec.hasLogo,
      leadContact: rec.leadContact || null, contacts: rec.contacts || [],
      files: (rec.files || []).map((f) => ({ fid: f.fid, kind: f.kind, name: f.name, size: f.size, at: f.at })),
    },
    discovery,
    blueprint,
  });
}

async function handlePortalFile(request, env) {
  const url = new URL(request.url);
  const sess = await getPortalSession(request, env);
  let rec;
  if (sess) {
    rec = await getCompany(env, sess.companyId);
    if (rec && rec.declined) return new Response('Hub access is disabled', { status: 403 });
    if (rec && !companyEmails(rec).includes(sess.email)) return new Response('Not signed in', { status: 401 });
  } else {
    // Admin preview: approved admins can pull files for the company they're
    // previewing (?company=<id>), matching the hub preview in handlePortalMe.
    const admin = await getAdminSession(request, env);
    if (!admin || !(await adminIsApproved(env, admin.email))) return new Response('Not signed in', { status: 401 });
    rec = await getCompany(env, (url.searchParams.get('company') || '').toString().trim().toLowerCase());
  }
  if (!rec) return new Response('Not found', { status: 404 });
  const fid = (url.searchParams.get('fid') || '').toString();
  if (!(rec.files || []).some((f) => f.fid === fid)) return new Response('Not found', { status: 404 });
  const stored = await env.BLUEPRINT_AUTH.get(`cofile:${rec.id}:${fid}`);
  if (!stored) return new Response('Not found', { status: 404 });
  return companyFileResponse(stored);
}

async function handlePortalLogout(request, env) {
  if (!sameOrigin(request)) return json(403, { ok: false, error: 'Bad origin' });
  const token = getCookie(request, PORTAL_COOKIE);
  if (/^[a-f0-9]{48}$/.test(token)) {
    await env.BLUEPRINT_AUTH.delete(`portal_session:${token}`).catch(() => {});
  }
  return withSecurityHeaders(new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'set-cookie': `${PORTAL_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`,
    },
  }));
}

// Top-level path segments that can never be company folders.
const PORTAL_RESERVED = new Set([
  'admin', 'api', 'discovery', 'blueprint', 'blueprints', 'discoveries',
  'build', 'portal', 'assets', 'vendor', 'legal', 'demo', 'companies',
  'company', 'estimate', 'onboarding', 'delivery', 'growth', 'favicon-32', 'index',
]);

async function findCompanyByBlueprintId(env, bpId) {
  return findCompanyBy(env, { meta: (m) => m.bp === bpId, full: (c) => c.blueprintId === bpId });
}

// A blueprint is actually viewable when it's a shipped bespoke page (in the
// registry) OR a draft whose templated content has been generated and marked
// ready by an admin. An un-generated draft is NOT viewable — the portal must
// keep showing "Under Review" instead of linking to a blank fallback.
async function blueprintDraft(env, id) {
  const raw = await env.BLUEPRINT_AUTH.get(`bp:${normalizeBlueprintId(id)}`);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

// Every draft write carries the fields list views need in KV metadata, so the
// pipeline reads one list() instead of every draft (drafts also hold the
// lifted website copy). dmeta:v1 backfilled older drafts.
function draftMeta(rec) {
  const c = rec.content || {};
  return {
    tv: parseInt(rec.templateVersion, 10) || 0, r: rec.ready ? 1 : 0,
    by: (rec.createdBy || '').slice(0, 100), n: (rec.name || '').slice(0, 100), ca: rec.createdAt || '',
    cs: (c.status || '').slice(0, 20), val: String((c.investment && c.investment.total) || '').slice(0, 40),
  };
}
function writeDraft(env, id, rec) {
  _tplEntryMemo.delete(id);
  return env.BLUEPRINT_AUTH.put(`bp:${id}`, JSON.stringify(rec), { metadata: draftMeta(rec) });
}
// The draft as list views need it, rebuilt from its summary (no read).
function draftFromMeta(id, m) {
  return { id, name: m.n, templateVersion: m.tv, ready: !!m.r, createdBy: m.by, createdAt: m.ca,
    ...(m.cs || m.val ? { content: { status: m.cs, investment: { total: m.val } } } : {}) };
}
async function backfillDraftMetaV1(env) {
  if (await env.BLUEPRINT_AUTH.get('dmeta:v1')) return;
  const todo = (await listAllKeys(env, 'bp:')).filter((k) => !k.metadata).map((k) => k.name.slice(3));
  for (let i = 0; i < todo.length; i += 50) {
    await Promise.all(todo.slice(i, i + 50).map(async (id) => { const d = await blueprintDraft(env, id); if (d) await writeDraft(env, id, d); }));
  }
  await env.BLUEPRINT_AUTH.put('dmeta:v1', '1');
}

// A Template blueprint's page folder, for its sub-asset requests (a page view
// fetches several at once): one shared draft read per id for 5s instead of
// one per asset. Only the folder mapping is cached, never the draft.
const _tplEntryMemo = new Map(); // id -> { at, p }
function templateEntryFor(env, id) {
  const hit = _tplEntryMemo.get(id);
  if (hit && Date.now() - hit.at < CO_CACHE_MS) return hit.p;
  if (_tplEntryMemo.size > 500) _tplEntryMemo.clear();
  const p = blueprintDraft(env, id).then(templateEntry, () => null);
  _tplEntryMemo.set(id, { at: Date.now(), p });
  return p;
}

// One-time adoption: when a shipped registry page uses the company's folder id
// but the company still links a name-derived draft slug (the creation flow at
// handleAdminCreateBlueprint derives the slug from the company NAME), re-home
// the draft record and its per-blueprint keys under the registry id and relink
// the company. Idempotent — a no-op once co.blueprintId matches the registry.
async function adoptRegistryBlueprint(env, co) {
  const entry = BLUEPRINT_REGISTRY.find((b) => b.id === co.id);
  if (!entry || co.blueprintId === entry.id) return co;
  const oldId = normalizeBlueprintId(co.blueprintId || '');
  const [oldDraft, targetRaw] = await Promise.all([
    co.blueprintId ? blueprintDraft(env, oldId) : Promise.resolve(null),
    env.BLUEPRINT_AUTH.get(`bp:${entry.id}`),
  ]);
  // Move the draft under the registry id only when the target slot is free;
  // if a bp:<registryId> record already exists, just relink the company.
  if (oldDraft && !targetRaw) {
    await writeDraft(env, entry.id, { ...oldDraft, id: entry.id });
    await env.BLUEPRINT_AUTH.delete(`bp:${oldId}`).catch(() => {});
    for (const prefix of ['bpmeta', 'bpallow', 'bptos', 'bpsigned']) {
      const v = await env.BLUEPRINT_AUTH.get(`${prefix}:${oldId}`);
      if (v !== null) {
        await env.BLUEPRINT_AUTH.put(`${prefix}:${entry.id}`, v);
        await env.BLUEPRINT_AUTH.delete(`${prefix}:${oldId}`).catch(() => {});
      }
    }
  }
  const next = { ...co, blueprintId: entry.id };
  await putCompany(env, next);
  await logActivity(env, null, { type: 'relinked', entity: 'blueprint', id: entry.id, name: entry.name, actor: 'system', detail: `adopted shipped page ${entry.num} for ${co.id}${oldDraft && !targetRaw ? ` (draft ${oldId} re-homed)` : ''}` });
  return next;
}
async function blueprintIsViewable(env, id) {
  const clean = normalizeBlueprintId(id);
  if (BLUEPRINT_REGISTRY.some((b) => b.id === clean)) return true;
  const draft = await blueprintDraft(env, clean);
  if (templateEntry(draft)) return !!draft.ready;
  return !!(draft && draft.content && draft.content.status === 'ready');
}

async function findCompanyByDiscoveryHandle(env, handle) {
  const clean = (handle || '').toString().trim().toLowerCase();
  if (!clean || clean === DEMO_DISCOVERY_HANDLE) return null;
  return findCompanyBy(env, { meta: (m) => m.dh === clean, full: (c) => c.discoveryHandle === clean });
}

// ── One-time migration: give every existing blueprint and discovery a
// portal company, so old clients get the new /<company>/ experience.
// Flag-guarded and idempotent; runs from the admin companies list.
let _comigrateV1Done = false;
async function migrateCompaniesV1(env) {
  if (_comigrateV1Done) return;
  if (await env.BLUEPRINT_AUTH.get('comigrate:v1')) { _comigrateV1Done = true; return; }
  await env.BLUEPRINT_AUTH.put('comigrate:v1', new Date().toISOString());

  const upsert = async (slug, patch) => {
    const id = slug.replace(/[^a-z0-9-]/g, '') || 'client';
    let rec = await getCompany(env, id);
    if (!rec) {
      rec = {
        id, name: patch.name || id, storeUrl: '', address: '', description: '',
        platform: '', erp: '', attioCompanyId: '', leadContact: null, contacts: [],
        palette: null, hasLogo: false, files: [], discoveryHandle: '', blueprintId: '',
        createdAt: new Date().toISOString(), createdBy: 'migration',
      };
    }
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined || v === null || v === '') continue;
      if (k === 'contacts') {
        const have = new Set((rec.contacts || []).map((c) => c.email).concat(rec.leadContact ? [rec.leadContact.email] : []));
        rec.contacts = [...(rec.contacts || []), ...v.filter((c) => c && c.email && !have.has(c.email))];
      } else if (k === 'leadContact') {
        if (!rec.leadContact) {
          rec.leadContact = v;
          rec.contacts = (rec.contacts || []).filter((c) => c.email !== v.email);
        }
      } else if (!rec[k]) {
        rec[k] = v;
      }
    }
    await putCompany(env, rec);
    return rec;
  };

  // 1. Every shipped blueprint plus every KV draft becomes a company; its
  //    contacts come from the blueprint record or the email allowlist.
  const drafts = await env.BLUEPRINT_AUTH.list({ prefix: 'bp:', limit: 500 });
  const bpEntries = BLUEPRINT_REGISTRY.map((b) => ({ id: b.id, name: b.name || b.id, website: '', leadContact: null, contacts: [] }));
  for (const k of drafts.keys) {
    try {
      const r = JSON.parse(await env.BLUEPRINT_AUTH.get(k.name));
      if (r && r.id) bpEntries.push({ id: r.id, name: r.name || r.id, website: r.website || '', leadContact: r.leadContact || null, contacts: r.associatedContacts || [] });
    } catch (_) { /* skip unreadable draft */ }
  }
  for (const bp of bpEntries) {
    let lead = bp.leadContact;
    let contacts = bp.contacts || [];
    if (!lead && !contacts.length) {
      try {
        const allow = JSON.parse((await env.BLUEPRINT_AUTH.get(`bpallow:${bp.id}`)) || '[]');
        const people = allow.filter((e) => typeof e === 'string' && EMAIL_RE.test(e)).map((email) => ({ name: '', email: email.toLowerCase(), title: '' }));
        lead = people[0] || null;
        contacts = people.slice(1);
      } catch (_) { /* no allowlist */ }
    }
    const slug = bp.website ? discoveryHandleFromWebsite(bp.website, bp.name) : bp.id;
    await upsert(slug, { name: bp.name, storeUrl: bp.website, blueprintId: bp.id, leadContact: lead, contacts });
  }

  // 2. Every discovery joins (or creates) the company matching its domain,
  //    bringing contacts, palette, and logo along.
  const discList = await env.BLUEPRINT_AUTH.list({ prefix: 'discovery:', limit: 500 });
  for (const k of discList.keys) {
    let rec;
    try { rec = JSON.parse(await env.BLUEPRINT_AUTH.get(k.name)); } catch { continue; }
    if (!rec || !rec.handle || rec.handle === DEMO_DISCOVERY_HANDLE) continue;
    if (rec.companyId && (await getCompany(env, rec.companyId))) continue;
    const slug = discoveryHandleFromWebsite(rec.website, rec.company);
    const lead = rec.leadContact || null;
    const co = await upsert(slug, {
      name: rec.company, storeUrl: rec.website, address: rec.address,
      discoveryHandle: rec.handle, palette: rec.palette || null,
      leadContact: lead, contacts: rec.associatedContacts || [],
    });
    if (rec.hasLogo && !co.hasLogo) {
      try {
        const id = k.name.slice('discovery:'.length);
        const logo = await env.BLUEPRINT_AUTH.get(`disclogo:${id}`);
        if (logo) { await env.BLUEPRINT_AUTH.put(`cologo:${co.id}`, logo); co.hasLogo = true; await putCompany(env, co); }
      } catch (_) { /* logo copy is best-effort */ }
    }
  }
}
