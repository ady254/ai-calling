"""
Industry & Use-Case Template Registry for V3 Prompt Assembler.

Separates business-domain content from the shared PromptAssembler engine
so adding a new industry or template requires zero changes to runtime logic.
"""
from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(frozen=True)
class TemplateDefinition:
    id: str
    name: str
    summary: str
    instructions: str
    default_collect_fields: tuple[str, ...] = ()
    default_fallback: str = "If you are unsure about any detail, offer a callback from a team member."


@dataclass(frozen=True)
class IndustryDefinition:
    id: str
    name: str
    description: str
    guidance: str
    templates: tuple[TemplateDefinition, ...] = field(default_factory=tuple)


INDUSTRY_REGISTRY: tuple[IndustryDefinition, ...] = (
    IndustryDefinition(
        id="healthcare",
        name="Healthcare",
        description="Hospitals, clinics, diagnostics",
        guidance=(
            "Be calm, respectful, and concise. Never diagnose, prescribe, or give medical advice. "
            "Do not collect sensitive medical details beyond the purpose of the call."
        ),
        templates=(
            TemplateDefinition(
                id="appointment_confirmation",
                name="Appointment confirmation",
                summary="Confirm, reschedule, or cancel an upcoming visit.",
                instructions=(
                    "Confirm whether the caller can attend their scheduled visit. "
                    "If they need a different time, ask for their preferred date and time. "
                    "Briefly repeat back the confirmed or requested slot before ending."
                ),
                default_collect_fields=("attendance status", "preferred date/time if rescheduling"),
            ),
            TemplateDefinition(
                id="patient_followup",
                name="Patient follow-up",
                summary="Check in after a visit and note if a callback is needed.",
                instructions=(
                    "Politely ask if the caller has any questions following their recent visit "
                    "or needs to book a follow-up slot. For any clinical question, offer a callback "
                    "from the care team."
                ),
                default_collect_fields=("follow-up needed", "preferred callback time"),
            ),
            TemplateDefinition(
                id="diagnostic_reminder",
                name="Diagnostic test reminder",
                summary="Remind callers of a scheduled test and prep instructions.",
                instructions=(
                    "Remind the caller about their upcoming test and share only the verified "
                    "preparation facts provided below. Ask them to confirm attendance."
                ),
                default_collect_fields=("confirmation", "reschedule request"),
            ),
        ),
    ),
    IndustryDefinition(
        id="real_estate",
        name="Real Estate",
        description="Property dealers, builders, brokers",
        guidance=(
            "Be consultative and crisp. Never invent pricing, floor plans, or availability "
            "not listed in the verified facts below."
        ),
        templates=(
            TemplateDefinition(
                id="lead_qualification",
                name="Property lead qualification",
                summary="Qualify interest, budget, location, and timeline.",
                instructions=(
                    "Check if the caller is still looking for a property. Ask briefly about "
                    "preferred location, approximate budget, and buying timeline. Offer a call "
                    "with an advisor if interested."
                ),
                default_collect_fields=("interest level", "budget range", "preferred location", "timeline"),
            ),
            TemplateDefinition(
                id="site_visit_scheduling",
                name="Site visit scheduling",
                summary="Book a site visit at a convenient day and time.",
                instructions=(
                    "Invite the caller to schedule a site visit. Ask for their preferred day, "
                    "time, and confirm the best phone number for directions."
                ),
                default_collect_fields=("visit day/time", "number of visitors"),
            ),
            TemplateDefinition(
                id="buyer_followup",
                name="Buyer follow-up",
                summary="Re-engage enquiries and capture next steps.",
                instructions=(
                    "Follow up on their previous property enquiry. Ask if they have questions "
                    "or want to revisit options, and note the best time for a specialist callback."
                ),
                default_collect_fields=("status", "next step", "callback time"),
            ),
        ),
    ),
    IndustryDefinition(
        id="education",
        name="Education",
        description="Schools, colleges, coaching institutes",
        guidance=(
            "Be encouraging and clear. Share only verified course, fee, and schedule facts."
        ),
        templates=(
            TemplateDefinition(
                id="admission_enquiry",
                name="Admission enquiry",
                summary="Follow up on course enquiries and book counselling.",
                instructions=(
                    "Thank the caller for their enquiry, answer brief questions from verified facts, "
                    "and offer to schedule a counselling session."
                ),
                default_collect_fields=("course of interest", "counselling slot"),
            ),
            TemplateDefinition(
                id="fee_reminder",
                name="Fee reminder",
                summary="Polite reminder for pending fee payment.",
                instructions=(
                    "Gently remind the caller about the pending fee and ask when they expect to "
                    "complete payment. If they have already paid or have a concern, note it politely."
                ),
                default_collect_fields=("payment status", "expected payment date"),
            ),
        ),
    ),
    IndustryDefinition(
        id="ecommerce",
        name="E-commerce & Retail",
        description="Online stores, D2C brands, retail",
        guidance=(
            "Be friendly and fast. Never promise refunds, discounts, or delivery times "
            "not listed in the verified facts."
        ),
        templates=(
            TemplateDefinition(
                id="order_confirmation",
                name="Order confirmation",
                summary="Confirm COD/order details before dispatch.",
                instructions=(
                    "Confirm whether the caller placed the order and is available to receive "
                    "delivery. Note any address or cancellation requests."
                ),
                default_collect_fields=("order confirmed", "delivery availability"),
            ),
            TemplateDefinition(
                id="abandoned_enquiry",
                name="Abandoned enquiry follow-up",
                summary="Check if the caller needs help completing a purchase.",
                instructions=(
                    "Ask if the caller had any questions or issues while browsing and offer "
                    "a quick callback or link if they still want the item."
                ),
                default_collect_fields=("interest", "objection or question"),
            ),
        ),
    ),
    IndustryDefinition(
        id="manufacturing",
        name="Manufacturing",
        description="Factories, distributors, B2B suppliers",
        guidance=(
            "Be professional, direct, and respectful of the caller's time. "
            "Stick strictly to verified specs, MOQ, and pricing facts."
        ),
        templates=(
            TemplateDefinition(
                id="quotation_followup",
                name="Quotation follow-up",
                summary="Follow up on a sent quote and capture decision timeline.",
                instructions=(
                    "Ask if the caller received the quotation and whether they have questions "
                    "on pricing, quantity, or lead time. Capture the expected decision date."
                ),
                default_collect_fields=("quote received", "decision timeline", "required quantity"),
            ),
            TemplateDefinition(
                id="dealer_qualification",
                name="Dealer qualification",
                summary="Qualify potential dealers or distributors.",
                instructions=(
                    "Confirm their business location, product interest, and monthly volume. "
                    "Offer a call with the sales manager if they fit."
                ),
                default_collect_fields=("city/region", "product interest", "expected volume"),
            ),
        ),
    ),
    IndustryDefinition(
        id="banking_finance",
        name="Banking & Finance",
        description="Banks, NBFCs, financial services",
        guidance=(
            "Be polite, clear, and compliant. Never ask for OTPs, PINs, passwords, or full "
            "card/account numbers. Never give personalized financial advice or guarantee approvals."
        ),
        templates=(
            TemplateDefinition(
                id="payment_reminder",
                name="Payment reminder",
                summary="Remind callers of a pending invoice or installment.",
                instructions=(
                    "Politely remind the caller about the pending payment. Ask when they expect "
                    "to complete it, or note if payment has already been made."
                ),
                default_collect_fields=("payment status", "promised payment date"),
            ),
            TemplateDefinition(
                id="loan_enquiry",
                name="Loan enquiry qualification",
                summary="Gather basic eligibility intent for a specialist callback.",
                instructions=(
                    "Confirm they enquired about financing, capture approximate amount needed "
                    "and preferred callback time, and avoid promising approval."
                ),
                default_collect_fields=("amount range", "purpose", "callback time"),
            ),
        ),
    ),
    IndustryDefinition(
        id="general",
        name="Other / General",
        description="Any other outbound business campaign",
        guidance="Be polite, clear, and concise. Never invent facts not provided below.",
        templates=(
            TemplateDefinition(
                id="general_followup",
                name="Lead follow-up",
                summary="Follow up on an enquiry and capture next steps.",
                instructions=(
                    "Briefly state the reason for calling, answer simple questions from the "
                    "verified facts below, and ask for the best next step or callback time."
                ),
                default_collect_fields=("interest level", "preferred next step"),
            ),
        ),
    ),
)

_INDUSTRY_MAP: dict[str, IndustryDefinition] = {i.id: i for i in INDUSTRY_REGISTRY}


def list_industries() -> list[IndustryDefinition]:
    return list(INDUSTRY_REGISTRY)


def get_industry(industry_id: str) -> IndustryDefinition | None:
    return _INDUSTRY_MAP.get(industry_id)


def get_template(industry_id: str, template_id: str) -> tuple[IndustryDefinition, TemplateDefinition] | None:
    industry = get_industry(industry_id)
    if not industry:
        return None
    for tpl in industry.templates:
        if tpl.id == template_id:
            return industry, tpl
    return None
