// =====================================
// BHANU PV SOLAR CONFIGURATION
// =====================================
const companySettings = {
  companyName: "BHANU PV SOLAR PVT. LTD.",
  tagline: "ENERGY FOR THE FUTURE",
  logo: "bhanu-pv-solar-logo.png",
  address: "Your trusted solar energy partner"
};
const pricingConfig = { defaultGst: 8.9, defaultSubsidy: 78000 };
const emiConfig = { interestRate: 10.5, processingFeePercent: 2, tenures: [6, 36, 60] };
const generationConfig = { unitsPerKwp: 1450, recordedPercent: 97, deemedLossPercent: 1, compensationRate: 4.5 };
const cableConfig = { dcPerKwp: 16, acBase: 12, acPerFloor: 4, laBase: 28, earthingBase: 45, conduitPerKwp: 14, roofInverterFactor: 0.75 };
const warrantyConfig = {
  included: ["Professional site survey and system design", "Installation, commissioning and handover", "Mobile monitoring application access", "Assistance for subsidy documentation"],
  notIncluded: ["Roof waterproofing or civil modification", "Utility meter / net-metering statutory fees", "Any scope not listed in this quotation", "Extra cable route beyond calculated scope"],
  items: [["Solar Panel (Product)", "12 Years"], ["Solar Panel (Production)", "25 Years"], ["Inverter", "10 Years"], ["Structure Design Life", "25 Years"], ["Structure Warranty", "10 Years"], ["Other Components", "1 Year"], ["Plant Performance Guarantee", "5 Years"]]
};
const termsConfig = {
  notes: [
    "This proposal is prepared for {{CUSTOMER_NAME}} for a {{SYSTEM_SIZE}} rooftop solar system and is valid as stated on {{QUOTATION_DATE}}.",
    "The quoted net price of {{NET_PRICE}} includes the stated system scope, GST and listed services. Any approved variation in site scope may be charged separately.",
    "The Central Government Direct Benefit Transfer shown as {{SUBSIDY}} is subject to prevailing policy, consumer eligibility and utility approval.",
    "The expected net effective price after eligible subsidy is {{EFFECTIVE_PRICE}}. Subsidy is not a deduction from the booking payment unless expressly confirmed.",
    "Generation estimates are based on normal irradiation and an unobstructed installation. Actual output can vary with weather, shading, soiling and grid conditions."
  ],
  terms: [
    "The customer shall provide safe, unrestricted access to the project site and necessary approvals before installation.",
    "All material remains the property of BHANU PV SOLAR PVT. LTD. until full payment of the applicable amount is received.",
    "Final design, module layout and cable routing remain subject to site feasibility and structural assessment.",
    "Any statutory, utility or civil work outside the quoted scope will be communicated and approved before execution.",
    "This quotation is governed by the payment milestones, warranty conditions and savings guarantee terms presented in this proposal."
  ],
  guarantee: [
    "Guaranteed generation is calculated from the system size and the stated annual generation assumption.",
    "Recorded generation is considered from the installed monitoring system after accounting for approved deemed generation loss.",
    "Compensation, if applicable, is calculated only for eligible lost units at the stated compensation rate.",
    "The guarantee does not apply to force majeure, extended grid outage, avoidable shading, damage, improper operation or unauthorized modification."
  ]
};

const DB_NAME = "BhanuSolarQuotationDB";
const DB_VERSION = 1;
let db;
let quotationData;
let currentRecordId = null;
let isViewOnly = false;
let quotationsCache = [];

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const clone = (value) => JSON.parse(JSON.stringify(value));
const num = (value) => Number(value) || 0;
const todayISO = () => new Date().toISOString().slice(0, 10);

function createDefaultQuotation() {
  return {
    customer: { name: "", mobile: "", email: "", address: "", city: "", state: "" },
    quotation: { number: "", date: todayISO(), validity: "Valid for 15 days" },
    system: { size: 5, location: "Residential rooftop", offering: "On-grid rooftop solar", powerBoost: "Optimised design included", floorHeight: 2, inverterLocation: "Ground floor", ladderScope: "Included up to 2 floors" },
    panel: { brand: "Premier Solar", model: "Mono PERC Half Cut", wattage: 540, quantity: 10 },
    inverter: { brand: "Solis", model: "S5-GR1P", capacity: "5 kW", quantity: 1 },
    structure: { type: "Hot dip galvanized MS structure" },
    pricing: { rooftopSystemPrice: 500000, discount: 25000, gstPercent: pricingConfig.defaultGst, subsidy: pricingConfig.defaultSubsidy, otherCharges: 0, powerBoostService: 0 },
    subsidy: {},
    emi: { downPayment: 100000, interestRate: emiConfig.interestRate, processingFeePercent: emiConfig.processingFeePercent, tenures: clone(emiConfig.tenures) },
    generation: { unitsPerKwp: generationConfig.unitsPerKwp, recordedPercent: generationConfig.recordedPercent, deemedLossPercent: generationConfig.deemedLossPercent, compensationRate: generationConfig.compensationRate },
    cable: {},
    calculationConfig: { cable: clone(cableConfig) },
    warranty: clone(warrantyConfig),
    terms: clone(termsConfig),
    calculations: {},
    snapshotVersion: 1,
    savedAt: null
  };
}

// The sole live quotation source used by every input, calculation and proposal page.
quotationData = createDefaultQuotation();

// Keep all quotation calculations in one deterministic calculation pass.
function calculateGST(priceAfterDiscount, gstPercent) { return priceAfterDiscount * (num(gstPercent) / 100); }
function calculateSubsidy() { return num(quotationData.pricing.subsidy); }
function calculatePricing() {
  const p = quotationData.pricing;
  const grossPrice = num(p.rooftopSystemPrice);
  const discountAmount = Math.min(num(p.discount), grossPrice);
  const priceAfterDiscount = grossPrice - discountAmount;
  const gstAmount = calculateGST(priceAfterDiscount, p.gstPercent);
  const powerBoostService = num(p.powerBoostService);
  const otherCharges = num(p.otherCharges);
  const netPrice = priceAfterDiscount + gstAmount + powerBoostService + otherCharges;
  const subsidy = calculateSubsidy();
  return { grossPrice, discountAmount, priceAfterDiscount, gstAmount, powerBoostService, otherCharges, subsidy, netPrice, netEffectivePrice: Math.max(0, netPrice - subsidy) };
}
function calculateEMI(projectCost, downPayment, annualRate, processingFeePercent, tenure) {
  const loanAmount = Math.max(0, projectCost - downPayment);
  const rate = num(annualRate) / 1200;
  const months = num(tenure);
  const monthlyEMI = !loanAmount || !months ? 0 : rate === 0 ? loanAmount / months : loanAmount * rate * Math.pow(1 + rate, months) / (Math.pow(1 + rate, months) - 1);
  const totalPayable = monthlyEMI * months;
  const totalInterest = totalPayable - loanAmount;
  const processingFee = loanAmount * num(processingFeePercent) / 100;
  return { tenure: months, projectCost, downPayment, loanAmount, monthlyEMI, totalInterest, processingFee, totalPayable: totalPayable + processingFee };
}
function calculateGeneration() {
  const g = quotationData.generation;
  const annualGeneration = num(quotationData.system.size) * num(g.unitsPerKwp);
  const recordedGeneration = annualGeneration * num(g.recordedPercent) / 100;
  const deemedGenerationLoss = annualGeneration * num(g.deemedLossPercent) / 100;
  return { annualGeneration, recordedGeneration, deemedGenerationLoss, lostGeneration: Math.max(0, annualGeneration - recordedGeneration - deemedGenerationLoss) };
}
function calculateSavingsGuarantee() {
  const year1 = calculateGeneration();
  const year2to5 = { ...year1, annualGeneration: year1.annualGeneration * .98, recordedGeneration: year1.recordedGeneration * .98, deemedGenerationLoss: year1.deemedGenerationLoss * .98, lostGeneration: year1.lostGeneration * .98 };
  return { year1: { ...year1, compensation: year1.lostGeneration * num(quotationData.generation.compensationRate) }, year2to5: { ...year2to5, compensation: year2to5.lostGeneration * num(quotationData.generation.compensationRate) } };
}
function calculateCableQuantities() {
  // A configuration snapshot keeps historical quotation quantities unchanged.
  const config = quotationData.calculationConfig?.cable || cableConfig;
  const size = num(quotationData.system.size);
  const floors = Math.max(1, num(quotationData.system.floorHeight));
  const roofInverter = /roof|terrace/i.test(quotationData.system.inverterLocation || "");
  const routeFactor = roofInverter ? config.roofInverterFactor : 1;
  return { dc: Math.ceil(size * config.dcPerKwp * routeFactor + floors * 4), ac: Math.ceil((config.acBase + floors * config.acPerFloor) * routeFactor), la: Math.ceil(config.laBase + size * 6 + floors * 5), earthing: Math.ceil(config.earthingBase + size * 7 + floors * 6), conduit: Math.ceil((size * config.conduitPerKwp + floors * 8) * routeFactor) };
}
function recalculate() {
  const pricing = calculatePricing();
  const generation = calculateGeneration();
  const guarantee = calculateSavingsGuarantee();
  const cable = calculateCableQuantities();
  const emi = quotationData.emi.tenures.map((months) => calculateEMI(pricing.netEffectivePrice, num(quotationData.emi.downPayment), quotationData.emi.interestRate, quotationData.emi.processingFeePercent, months));
  quotationData.calculations = { pricing, generation, guarantee, cable, emi };
  quotationData.cable = cable;
  return quotationData.calculations;
}
function formatCurrency(value) { return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(num(value)).replace("₹", "Rs. "); }
function formatNumber(value, digits = 0) { return new Intl.NumberFormat("en-IN", { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(num(value)); }
function formatDate(value) { if (!value) return "-"; const d = new Date(`${value}T00:00:00`); return Number.isNaN(d) ? value : d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }); }
function getByPath(obj, path) { return path.split(".").reduce((result, key) => result?.[key], obj); }
function setByPath(obj, path, value) { const keys = path.split("."); const last = keys.pop(); const target = keys.reduce((result, key) => result[key], obj); target[last] = value; }
function cleanFileName(value) { return (value || "Customer").replace(/[^a-z0-9]+/gi, "_").replace(/^_|_$/g, ""); }

function logoMarkup() { return `<img src="${companySettings.logo}" alt="Bhanu PV Solar logo">`; }
function pageStart(title, page, kicker = "BHANU PV SOLAR PROPOSAL") {
  return `<article class="quotation-page"><div class="quote-header"><div>${logoMarkup()}</div><div class="quote-meta"><strong>${quotationData.quotation.number}</strong><br>${formatDate(quotationData.quotation.date)}<br>${quotationData.quotation.validity}</div></div><p class="quote-kicker">${kicker}</p><h2 class="quote-title">${title}</h2>`;
}
function pageEnd(page) { return `<div class="quote-footer"><span><b>BHANU PV SOLAR PVT. LTD.</b> | ${companySettings.tagline}</span><span class="page-number">${String(page).padStart(2, "0")} / 10</span></div></article>`; }
function resolvePlaceholders(text) {
  const c = quotationData.calculations.pricing;
  return text.replace(/{{CUSTOMER_NAME}}/g, quotationData.customer.name || "Valued Customer").replace(/{{SYSTEM_SIZE}}/g, `${formatNumber(quotationData.system.size, 2)} kWp`).replace(/{{QUOTATION_DATE}}/g, formatDate(quotationData.quotation.date)).replace(/{{SUBSIDY}}/g, formatCurrency(c.subsidy)).replace(/{{NET_PRICE}}/g, formatCurrency(c.netPrice)).replace(/{{EFFECTIVE_PRICE}}/g, formatCurrency(c.netEffectivePrice));
}
function generationRows(guarantee) {
  const rows = [["Guaranteed Generation (A)", guarantee.year1.annualGeneration, guarantee.year2to5.annualGeneration, "Installed monitoring and generation model"], ["Recorded Generation (B)", guarantee.year1.recordedGeneration, guarantee.year2to5.recordedGeneration, "Generation meter / application"], ["Deemed Generation Loss (C)", guarantee.year1.deemedGenerationLoss, guarantee.year2to5.deemedGenerationLoss, "Approved grid interruption record"], ["Lost Generation (A-B-C)", guarantee.year1.lostGeneration, guarantee.year2to5.lostGeneration, "A less B less C"], ["Compensation", guarantee.year1.compensation, guarantee.year2to5.compensation, `Rs. ${formatNumber(quotationData.generation.compensationRate, 2)} per eligible unit"]];
  return rows.map((row, index) => `<tr class="${index === 4 ? "strong-row" : ""}"><td>${row[0]}</td><td>${index === 4 ? formatCurrency(row[1]) : `${formatNumber(row[1])} units`}</td><td>${index === 4 ? formatCurrency(row[2]) : `${formatNumber(row[2])} units`}</td><td>${row[3]}</td></tr>`).join("");
}
function renderSavingsPromisePage() {
  const g = quotationData.calculations.guarantee;
  return `${pageStart("Savings Guarantee Solar With <span class=\"accent\">Money-Back Promise</span>", 1, "PERFORMANCE CONFIDENCE")}<div class="presentation-band"></div><div class="presentation-dot"></div><p class="quote-copy">A solar investment should perform with confidence. Our transparent savings guarantee records generation, recognises eligible losses and provides a defined compensation mechanism.</p><table class="quote-table"><thead><tr><th>Description</th><th>Year 1</th><th>Year 2-5</th><th>Source of Truth</th></tr></thead><tbody>${generationRows(g)}</tbody></table><div class="promise-note">For a <strong>${formatNumber(quotationData.system.size, 2)} kWp rooftop solar system</strong>, every eligible lost unit is calculated fairly using the agreed compensation rate.</div>${pageEnd(1)}`;
}
function renderOfferPage() {
  const d = quotationData; const items = [["SZ", "System Size", `${formatNumber(d.system.size, 2)} kWp`], ["IN", "Inverter", `${d.inverter.brand || "-"} ${d.inverter.model || ""}`], ["ST", "Structure Type", d.structure.type], ["OF", "Offering", d.system.offering], ["LD", "Ladder (Scope)", d.system.ladderScope], ["PN", "Solar Panels", `${d.panel.brand || "-"} ${d.panel.model || ""}`], ["DT", "Quotation Date", formatDate(d.quotation.date)], ["PB", "Power Boost", d.system.powerBoost], ["FL", "Floor Height", `${d.system.floorHeight || 0} floor(s)`], ["LC", "Inverter Location", d.system.inverterLocation]];
  return `${pageStart("Our <span class=\"accent\">offer</span> for you", 2, "PERSONALISED SOLAR PROPOSAL")}<div class="offer-customer"><p>Prepared exclusively for</p><h3>${d.customer.name || "Valued Customer"}</h3><p>${d.customer.mobile || "Mobile not provided"} &nbsp; | &nbsp; ${[d.customer.city, d.customer.state].filter(Boolean).join(", ") || "Site location to be confirmed"}</p></div><div class="offer-grid">${items.map((item) => `<div class="offer-item"><span class="offer-icon">${item[0]}</span><div><label>${item[1]}</label><b>${item[2] || "-"}</b></div></div>`).join("")}</div><div class="promise-note">Designed to make your transition to clean energy simple, clear and dependable from proposal through installation.</div>${pageEnd(2)}`;
}
function renderPricePage() {
  const p = quotationData.calculations.pricing;
  const rows = [["Rooftop System", p.grossPrice], ["10 Year Anniversary Discount", -p.discountAmount], ["Power Boost Service", p.powerBoostService], ["Other Charges", p.otherCharges], ["GST", p.gstAmount], ["Net Price", p.netPrice], ["Central Government Direct Benefit Transfer", -p.subsidy]];
  return `${pageStart("Price", 3, "COMMERCIAL SUMMARY")}<div class="price-hero"><div><p>Proposal value for ${quotationData.customer.name || "your solar project"}</p><strong>${formatCurrency(p.netEffectivePrice)}</strong></div><p>${formatNumber(quotationData.system.size, 2)} kWp system<br>All values in Indian Rupees</p></div><table class="quote-table"><thead><tr><th>Price</th><th>Cost</th></tr></thead><tbody>${rows.map((r, i) => `<tr class="${i === 5 ? "strong-row" : ""}"><td>${r[0]}</td><td>${r[1] < 0 ? "- " : ""}${formatCurrency(Math.abs(r[1]))}</td></tr>`).join("")}<tr class="final-row"><td>Net Effective Price*</td><td>${formatCurrency(p.netEffectivePrice)}</td></tr></tbody></table><p class="quote-copy">*Effective price is calculated after the eligible direct benefit transfer. Disbursement remains subject to applicable government policy and approval.</p>${pageEnd(3)}`;
}
function renderNotesPage() { return `${pageStart("Notes", 4, "IMPORTANT INFORMATION")}<p class="quote-copy">A few clear details to help you make an informed decision before we begin your solar journey.</p><ol class="notes-list">${quotationData.terms.notes.map((note) => `<li>${resolvePlaceholders(note)}</li>`).join("")}</ol>${pageEnd(4)}`; }
function renderAdditionalNotes() {
  const c = quotationData.calculations.cable;
  const rows = [["DC", c.dc], ["AC", c.ac], ["LA", c.la], ["Earthing", c.earthing], ["Conduit", c.conduit]];
  return `${pageStart("Additional <span class=\"accent\">Note</span>", 5, "INSTALLATION PLANNING")}<p class="quote-copy">Indicative material quantities have been calculated from the proposed system size, floor height and inverter location. Final routing will be confirmed during site execution.</p><table class="quote-table quantity-table"><thead><tr><th>Item</th><th>Calculated quantity (metres)</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${r[0]}</td><td>${formatNumber(r[1])} m</td></tr>`).join("")}</tbody></table><p class="quantity-note">Calculation basis: ${formatNumber(quotationData.system.size, 2)} kWp system, ${quotationData.system.floorHeight || 0} floor(s), inverter at ${quotationData.system.inverterLocation || "site location"}. Quantities are indicative and may vary after final cable routing.</p>${pageEnd(5)}`;
}
function renderEMIPage() {
  const rows = [["Project Cost", "projectCost"], ["Down Payment", "downPayment"], ["Loan Amount", "loanAmount"], ["Monthly EMI", "monthlyEMI"], ["Processing Fees", "processingFee"], ["Monthly Savings", "monthlySavings"]];
  const emi = quotationData.calculations.emi.map((item) => ({ ...item, monthlySavings: quotationData.calculations.generation.annualGeneration * 6.5 / 12 }));
  return `${pageStart("Flexible financing to suit <span class=\"accent\">every budget</span>", 6, "PAYMENT FLEXIBILITY")}<p class="quote-copy">Choose a repayment structure that supports a comfortable move to solar. These are indicative financing illustrations, subject to lender approval.</p><div class="emi-card"><h3>EMI Payments</h3><p>Based on ${formatCurrency(quotationData.calculations.pricing.netEffectivePrice)} effective project cost, ${formatNumber(quotationData.emi.interestRate, 1)}% annual interest and ${formatNumber(quotationData.emi.processingFeePercent, 1)}% processing fee.</p><table class="quote-table emi-table"><thead><tr><th>Tenure</th>${emi.map((e) => `<th>${e.tenure} Months</th>`).join("")}</tr></thead><tbody>${rows.map(([label, key]) => `<tr><td>${label}</td>${emi.map((e) => `<td>${formatCurrency(e[key])}</td>`).join("")}</tr>`).join("")}</tbody></table></div><div class="finance-note">Your estimated solar savings are shown as an illustrative monthly offset and will vary with tariff, consumption and generation.</div>${pageEnd(6)}`;
}
function renderPaymentTerms() {
  const p = quotationData.calculations.pricing; const milestones = [["Booking", "10%", "10%"], ["Design Approval", "20%", "20%"], ["Before Material Dispatch", "50%", "50%"], ["30 Days Post Installation", "20%", "20%"]];
  return `${pageStart("Payment Terms", 7, "PROJECT MILESTONES")}<p class="quote-copy">A transparent payment schedule aligned with tangible delivery milestones. Direct payment values are based on the net project price before subsidy disbursement.</p><table class="quote-table payment-table"><thead><tr><th>Project Milestone</th><th>Monthly EMI</th><th>Direct Payment</th></tr></thead><tbody>${milestones.map((m) => `<tr><td>${m[0]}</td><td>${m[1]}</td><td>${formatCurrency(p.netPrice * Number(m[2].replace("%", "")) / 100)}</td></tr>`).join("")}</tbody></table><div class="promise-note">Please complete each approved payment milestone on time to keep procurement, installation and utility application timelines on track.</div>${pageEnd(7)}`;
}
function renderTermsPage() { return `${pageStart("Terms and <span class=\"accent\">Conditions</span>", 8, "AGREEMENT SUMMARY")}<p class="quote-copy">These standard terms are a clear foundation for a smooth project. Please review them before approving the proposal.</p><ol class="terms-list">${quotationData.terms.terms.map((term) => `<li>${resolvePlaceholders(term)}</li>`).join("")}</ol>${pageEnd(8)}`; }
function renderWarrantyPage() {
  const w = quotationData.warranty;
  return `${pageStart("Warranty and <span class=\"green\">Services</span>", 9, "LONG-TERM PEACE OF MIND")}<div class="warranty-grid"><section class="warranty-panel"><h3>What You Get</h3><ul>${w.included.map((item) => `<li>${item}</li>`).join("")}</ul></section><section class="warranty-panel not-included"><h3>What Is Not Included</h3><ul>${w.notIncluded.map((item) => `<li>${item}</li>`).join("")}</ul></section></div><table class="quote-table warranty-table"><thead><tr><th>Components</th><th>Years</th></tr></thead><tbody>${w.items.map((item) => `<tr><td>${item[0]}</td><td>${item[1]}</td></tr>`).join("")}</tbody></table>${pageEnd(9)}`;
}
function renderSavingsPage() {
  const g = quotationData.calculations.guarantee;
  return `${pageStart("Savings <span class=\"accent\">Guarantee</span>", 10, "HOW IT WORKS")}<p class="quote-copy">Our performance approach makes the generation commitment visible, measurable and easy to understand over the first five years.</p><div class="how-works"><div class="how-step"><b>01 | Measure</b><p>Guaranteed generation is set at ${formatNumber(g.year1.annualGeneration)} units in Year 1 for this ${formatNumber(quotationData.system.size, 2)} kWp system.</p></div><div class="how-step"><b>02 | Adjust</b><p>Approved grid-related deemed loss is separated from the recorded generation calculation.</p></div><div class="how-step"><b>03 | Compensate</b><p>Eligible lost units are compensated at Rs. ${formatNumber(quotationData.generation.compensationRate, 2)} per unit.</p></div></div><h3 style="margin-top:9mm;font-size:15px">Adjustment mechanism</h3><table class="quote-table"><thead><tr><th>Measure</th><th>Year-1</th><th>Year 2-5</th><th>Compensation for lost units</th></tr></thead><tbody><tr><td>Guaranteed Generation</td><td>${formatNumber(g.year1.annualGeneration)} units</td><td>${formatNumber(g.year2to5.annualGeneration)} units</td><td rowspan="4">Year 1: ${formatCurrency(g.year1.compensation)}<br>Year 2-5: ${formatCurrency(g.year2to5.compensation)}</td></tr><tr><td>Recorded Generation</td><td>${formatNumber(g.year1.recordedGeneration)} units</td><td>${formatNumber(g.year2to5.recordedGeneration)} units</td></tr><tr><td>Deemed Generation Loss</td><td>${formatNumber(g.year1.deemedGenerationLoss)} units</td><td>${formatNumber(g.year2to5.deemedGenerationLoss)} units</td></tr><tr class="strong-row"><td>Lost Generation</td><td>${formatNumber(g.year1.lostGeneration)} units</td><td>${formatNumber(g.year2to5.lostGeneration)} units</td></tr></tbody></table><h3 style="margin-top:8mm;font-size:13px">Terms and Conditions for Savings Guarantee</h3><ol class="terms-list" style="margin-top:3mm">${quotationData.terms.guarantee.map((term) => `<li>${term}</li>`).join("")}</ol>${pageEnd(10)}`;
}
function renderQuotation() {
  recalculate();
  $("#quotation-preview").innerHTML = [renderSavingsPromisePage(), renderOfferPage(), renderPricePage(), renderNotesPage(), renderAdditionalNotes(), renderEMIPage(), renderPaymentTerms(), renderTermsPage(), renderWarrantyPage(), renderSavingsPage()].join("");
  $("#preview-number").textContent = quotationData.quotation.number || "DRAFT";
}

function syncFormFromData() { $$('[data-path]').forEach((input) => { input.value = getByPath(quotationData, input.dataset.path) ?? ""; }); }
function syncDataFromForm(event) {
  const input = event.target;
  if (!input.dataset.path || isViewOnly) return;
  const current = getByPath(quotationData, input.dataset.path);
  setByPath(quotationData, input.dataset.path, typeof current === "number" ? num(input.value) : input.value);
  recalculate(); renderQuotation();
}
function setViewOnly(value) {
  isViewOnly = value;
  $("#quotation-form").querySelectorAll("input, textarea").forEach((field) => { if (!field.readOnly) field.disabled = value; });
  $("#view-mode-note").hidden = !value;
  $("#save-btn").disabled = value;
  $("#form-status").textContent = value ? "Saved snapshot" : currentRecordId ? "Editing saved quotation" : "Draft";
}
function showView(id) {
  $$(".view").forEach((view) => view.classList.remove("active-view"));
  $$(".nav-link").forEach((link) => link.classList.toggle("active", link.dataset.viewTarget === id));
  $(`#${id}`).classList.add("active-view");
  const titles = { "dashboard-view": ["Quotation overview", "BHANU PV SOLAR PVT. LTD."], "editor-view": ["Quotation studio", "LIVE PROPOSAL BUILDER"], "history-view": ["Old quotations", "LOCAL QUOTATION ARCHIVE"] };
  $("#view-title").textContent = titles[id][0]; $("#view-eyebrow").textContent = titles[id][1];
  if (window.innerWidth < 821) $(".sidebar").classList.remove("open");
  window.scrollTo({ top: 0, behavior: "smooth" });
}
async function generateQuotationNumber() {
  const year = new Date().getFullYear();
  const values = await getAllRecords("quotations");
  const used = new Set(values.map((record) => record.data?.quotation?.number || record.quotationNumber));
  let number = 1; let candidate;
  do { candidate = `QT-${year}-${String(number).padStart(3, "0")}`; number += 1; } while (used.has(candidate));
  return candidate;
}
async function startNewQuotation(seed = null) {
  quotationData = seed ? clone(seed) : createDefaultQuotation();
  quotationData.quotation.number = await generateQuotationNumber();
  quotationData.quotation.date = todayISO(); quotationData.savedAt = null;
  currentRecordId = null; setViewOnly(false); syncFormFromData(); renderQuotation(); $("#editor-heading").textContent = "New quotation"; showView("editor-view");
}

function openDatabase() { return new Promise((resolve, reject) => { const request = indexedDB.open(DB_NAME, DB_VERSION); request.onupgradeneeded = () => { const database = request.result; if (!database.objectStoreNames.contains("quotations")) database.createObjectStore("quotations", { keyPath: "id" }); if (!database.objectStoreNames.contains("settings")) database.createObjectStore("settings", { keyPath: "key" }); }; request.onsuccess = () => { db = request.result; resolve(db); }; request.onerror = () => reject(request.error); }); }
function transaction(store, mode = "readonly") { return db.transaction(store, mode).objectStore(store); }
function getAllRecords(store) { return new Promise((resolve, reject) => { const request = transaction(store).getAll(); request.onsuccess = () => resolve(request.result || []); request.onerror = () => reject(request.error); }); }
function getRecord(store, id) { return new Promise((resolve, reject) => { const request = transaction(store).get(id); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); }); }
function putRecord(store, value) { return new Promise((resolve, reject) => { const request = transaction(store, "readwrite").put(value); request.onsuccess = () => resolve(value); request.onerror = () => reject(request.error); }); }
function deleteRecord(store, id) { return new Promise((resolve, reject) => { const request = transaction(store, "readwrite").delete(id); request.onsuccess = () => resolve(); request.onerror = () => reject(request.error); }); }
function clearStore(store) { return new Promise((resolve, reject) => { const request = transaction(store, "readwrite").clear(); request.onsuccess = () => resolve(); request.onerror = () => reject(request.error); }); }
async function seedSettings() { const saved = await getRecord("settings", "configuration"); if (!saved) await putRecord("settings", { key: "configuration", savedAt: new Date().toISOString(), value: { companySettings, pricingConfig, emiConfig, generationConfig, cableConfig, warrantyConfig, termsConfig } }); }
function snapshotRecord() { recalculate(); quotationData.savedAt = new Date().toISOString(); return { id: currentRecordId || crypto.randomUUID(), quotationNumber: quotationData.quotation.number, customerName: quotationData.customer.name, mobile: quotationData.customer.mobile, systemSize: num(quotationData.system.size), netEffectivePrice: quotationData.calculations.pricing.netEffectivePrice, quotationDate: quotationData.quotation.date, updatedAt: quotationData.savedAt, data: clone(quotationData) }; }
async function saveQuotation() { if (isViewOnly) return; if (!quotationData.customer.name.trim()) { showToast("Enter the customer name before saving.", "error"); $("[data-path='customer.name']").focus(); return; } const existing = await getAllRecords("quotations"); if (existing.some((item) => item.quotationNumber === quotationData.quotation.number && item.id !== currentRecordId)) { quotationData.quotation.number = await generateQuotationNumber(); syncFormFromData(); showToast("A new unique quotation number was assigned before saving.", "success"); } const record = snapshotRecord(); await putRecord("quotations", record); currentRecordId = record.id; $("#editor-heading").textContent = `Editing ${record.quotationNumber}`; $("#form-status").textContent = "Saved locally"; showToast("Quotation snapshot saved locally.", "success"); await refreshQuotationLists(); }
async function loadQuotation(id, mode = "view") { const record = await getRecord("quotations", id); if (!record) { showToast("Quotation not found.", "error"); return; } quotationData = clone(record.data); currentRecordId = record.id; syncFormFromData(); renderQuotation(); setViewOnly(mode === "view"); $("#editor-heading").textContent = mode === "view" ? `Viewing ${record.quotationNumber}` : `Editing ${record.quotationNumber}`; showView("editor-view"); }
async function editQuotation(id) { return loadQuotation(id, "edit"); }
async function duplicateQuotation(id) { const record = await getRecord("quotations", id); if (!record) return; await startNewQuotation(record.data); showToast("Quotation duplicated. Review and save it with the new number.", "success"); }
async function deleteQuotation(id) { const record = await getRecord("quotations", id); if (!record || !confirm(`Delete ${record.quotationNumber}? This cannot be undone.`)) return; await deleteRecord("quotations", id); if (currentRecordId === id) await startNewQuotation(); showToast("Quotation deleted.", "success"); await refreshQuotationLists(); }
async function loadAllQuotations() { quotationsCache = (await getAllRecords("quotations")).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)); return quotationsCache; }
function actionButtons(record) { return `<button class="table-action" data-action="view" data-id="${record.id}">View</button><button class="table-action" data-action="edit" data-id="${record.id}">Edit</button><button class="table-action" data-action="duplicate" data-id="${record.id}">Duplicate</button><button class="table-action" data-action="pdf" data-id="${record.id}">PDF</button><button class="table-action" data-action="print" data-id="${record.id}">Print</button><button class="table-action delete" data-action="delete" data-id="${record.id}">Delete</button>`; }
function renderRows(records, destination, compact = false) { const body = $(destination); if (!records.length) { body.innerHTML = `<tr><td colspan="7" class="empty-row">No saved quotations yet. Create your first proposal to see it here.</td></tr>`; return; } body.innerHTML = records.map((record) => `<tr><td><strong>${record.quotationNumber}</strong></td><td>${record.customerName || "-"}</td>${compact ? "" : `<td>${record.mobile || "-"}</td>`}<td>${formatNumber(record.systemSize, 2)} kWp</td><td>${formatCurrency(record.netEffectivePrice)}</td><td>${formatDate(record.quotationDate)}</td><td class="actions-cell">${actionButtons(record)}</td></tr>`).join(""); }
function updateDashboardMetrics(records) { const month = new Date().toISOString().slice(0, 7); const names = new Set(records.map((r) => (r.customerName || "").toLowerCase()).filter(Boolean)); const totalSize = records.reduce((sum, r) => sum + num(r.systemSize), 0); const totalValue = records.reduce((sum, r) => sum + num(r.netEffectivePrice), 0); $("#metric-total").textContent = records.length; $("#metric-month").textContent = records.filter((r) => (r.quotationDate || "").slice(0, 7) === month).length; $("#metric-customers").textContent = names.size; $("#metric-size").textContent = `${formatNumber(records.length ? totalSize / records.length : 0, 2)} kWp`; $("#metric-value").textContent = formatCurrency(totalValue); }
async function refreshQuotationLists() { const records = await loadAllQuotations(); updateDashboardMetrics(records); renderRows(records.slice(0, 5), "#recent-table", true); filterHistory(); }
function filterHistory() { const search = ($("#history-search").value || "").toLowerCase().trim(); const records = quotationsCache.filter((r) => [r.quotationNumber, r.customerName, r.mobile].some((v) => (v || "").toLowerCase().includes(search))); renderRows(records, "#history-table"); $("#history-count").textContent = `${records.length} ${records.length === 1 ? "record" : "records"}`; }
async function exportBackup() { const [quotations, settings] = await Promise.all([getAllRecords("quotations"), getAllRecords("settings")]); const backup = { application: "Bhanu PV Solar Smart Quotation Generator", exportedAt: new Date().toISOString(), quotations, settings }; downloadBlob(JSON.stringify(backup, null, 2), "bhanu-solar-quotation-backup.json", "application/json"); showToast("Backup exported.", "success"); }
async function importBackup(file) { if (!file) return; try { const backup = JSON.parse(await file.text()); if (!Array.isArray(backup.quotations)) throw new Error("Invalid backup"); const replace = confirm("Press OK to replace all local quotations. Press Cancel to merge this backup with your existing data."); if (replace) { await clearStore("quotations"); await clearStore("settings"); } for (const record of backup.quotations) { if (record?.id && record?.data) await putRecord("quotations", record); } for (const setting of backup.settings || []) if (setting?.key) await putRecord("settings", setting); await refreshQuotationLists(); showToast("Backup imported successfully.", "success"); } catch { showToast("Unable to import this backup file.", "error"); } finally { $("#import-file").value = ""; } }
function downloadBlob(content, filename, type) { const blob = new Blob([content], { type }); const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = filename; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
async function generatePDF() { const button = $("#pdf-btn"); const previous = button.textContent; try { button.disabled = true; button.textContent = "Generating PDF..."; renderQuotation(); await new Promise((resolve) => setTimeout(resolve, 100)); const { jsPDF } = window.jspdf; const pdf = new jsPDF({ orientation: "p", unit: "mm", format: "a4", compress: true }); const pages = $$("#quotation-preview .quotation-page"); for (let index = 0; index < pages.length; index += 1) { const canvas = await html2canvas(pages[index], { scale: 2, useCORS: true, backgroundColor: "#ffffff", logging: false }); const image = canvas.toDataURL("image/jpeg", .96); if (index) pdf.addPage("a4", "p"); pdf.addImage(image, "JPEG", 0, 0, 210, 297, undefined, "FAST"); } const file = `BHANU_PV_SOLAR_Quotation_${quotationData.quotation.number}_${cleanFileName(quotationData.customer.name)}.pdf`; pdf.save(file); showToast("PDF downloaded successfully.", "success"); } catch (error) { console.error(error); showToast("Unable to generate PDF. Please try again.", "error"); } finally { button.disabled = false; button.textContent = previous; } }
function printQuotation() { renderQuotation(); window.print(); }
function showToast(message, type = "") { const toast = $("#toast"); toast.textContent = message; toast.className = `toast visible ${type}`; clearTimeout(showToast.timer); showToast.timer = setTimeout(() => { toast.className = "toast"; }, 3600); }
async function handleTableAction(event) { const button = event.target.closest("[data-action]"); if (!button) return; const { action, id } = button.dataset; if (action === "view") await loadQuotation(id, "view"); if (action === "edit") await editQuotation(id); if (action === "duplicate") await duplicateQuotation(id); if (action === "delete") await deleteQuotation(id); if (action === "pdf" || action === "print") { await loadQuotation(id, "view"); if (action === "pdf") await generatePDF(); else printQuotation(); } }
function bindEvents() {
  $$(".nav-link").forEach((link) => link.addEventListener("click", () => showView(link.dataset.viewTarget)));
  $$(".show-history").forEach((button) => button.addEventListener("click", () => showView("history-view")));
  $$("#new-quote-btn, #top-new-btn, #history-new-btn").forEach((button) => button.addEventListener("click", () => startNewQuotation()));
  $("#quotation-form").addEventListener("input", syncDataFromForm);
  $("#save-btn").addEventListener("click", saveQuotation); $("#pdf-btn").addEventListener("click", generatePDF); $("#print-btn").addEventListener("click", printQuotation); $("#preview-btn").addEventListener("click", () => $(".preview-shell").scrollIntoView({ behavior: "smooth", block: "start" }));
  $("#reset-btn").addEventListener("click", () => { if (confirm("Start a fresh quotation? Unsaved changes will be removed.")) startNewQuotation(); });
  $("#return-edit-btn").addEventListener("click", () => setViewOnly(false));
  $("#history-search").addEventListener("input", filterHistory); $("#recent-table").addEventListener("click", handleTableAction); $("#history-table").addEventListener("click", handleTableAction);
  $("#export-backup-btn").addEventListener("click", exportBackup); $("#import-backup-btn").addEventListener("click", () => $("#import-file").click()); $("#import-file").addEventListener("change", (event) => importBackup(event.target.files[0]));
  $("#mobile-menu").addEventListener("click", () => $(".sidebar").classList.toggle("open"));
}
async function initialize() { try { await openDatabase(); await seedSettings(); await loadAllQuotations(); quotationData = createDefaultQuotation(); quotationData.quotation.number = await generateQuotationNumber(); recalculate(); syncFormFromData(); renderQuotation(); bindEvents(); await refreshQuotationLists(); } catch (error) { console.error(error); showToast("Local storage could not be initialized in this browser.", "error"); } }
document.addEventListener("DOMContentLoaded", initialize);