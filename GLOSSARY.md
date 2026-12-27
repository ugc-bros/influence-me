# Glossary

Onset is a marketplace where brands hire creators to record and publish videos, with all the money going through the platform. Each entry gives the term, its identifier in code and in the database, and the Spanish word that the screens, the column comments and the tickets use.

The glossary covers the whole model, including what has no screens or routes yet. What already exists: [docs/api/endpoints.md](docs/api/endpoints.md).

## Language

### People and accounts

**User** (`user`, _Usuario_):
A person who signs in to the platform with Google, Apple or an email code.
_Avoid_: Account, profile

**Brand** (`brand`, _Marca_):
An organization that publishes **Campaigns** and pays. One or more **Users** operate it as **Members**.
_Avoid_: Company, client, advertiser

**Brand onboarding** (`onboarding`, _Onboarding de Marca_):
The 7 steps in which a **Brand** says what it is looking for and ends up with its first **Campaign** as a draft. It happens once. Its `plan` step proposes that Campaign; it is not the **Plan** of the **Subscription**. A **Creator** goes through **Verification** instead.
_Avoid_: Setup, registration

**Member** (`brand_member`, _Miembro_):
The link between a **User** and a **Brand** that lets the User act on its behalf, with a **Role**.
_Avoid_: Team user, collaborator

**Role** (`brand_role`, _Rol_):
A set of permissions that defines what a **Member** can do inside their **Brand**.
_Avoid_: User type, profile

**Creator** (`creator`, _Creadora_):
The profile of a **User** who applies, signs **Contracts**, delivers and gets paid. Each User has at most one.
_Avoid_: Influencer, content creator, talent

**Admin** (`staff_member`, _Admin_):
A **User** from the platform's team who verifies **Creators**, resolves **Objections** and **Appeals** and maintains the **Rate card**, depending on their **Staff roles**.
_Avoid_: Superuser, operator

**Staff role** (`staff_role`, _Rol de staff_):
A set of permissions of an **Admin** (support, finance, superadmin). It is independent of the **Role** in a **Brand**.

**Impersonation** (`impersonation_session`, _Impersonación_):
A time-limited session, with a stated reason, in which an **Admin** sees the platform as another **User** to give support.
_Avoid_: Log in as user

**Session** (`session`, _Sesión_):
The time during which a **User** who has signed in can use the platform without identifying again. Amplify Auth manages it. A User can have several open at once, one per device, and each one expires or is closed by the User. An **Admin**'s also closes after inactivity and a few hours after it was opened. An **Impersonation** is a limited Session of an **Admin**.
_Avoid_: Token, access, login

**Username** (`username`, _Nombre de usuario_):
The unique identifier of a **Creator** on their public page (`/@username`). Only unaccented letters, numbers and underscores. It is different from the display name, which does keep accents.
_Avoid_: Handle, alias, nickname

**Verification** (_Verificación_):
The review in which an **Admin** activates a new **Creator**: their profile and their test video.
_Avoid_: Approval, validation

**Verified** and **declared** (_verificado_, _declarado_):
The label on a fact in a **Creator**'s portfolio: verified if the platform checked it (a connected account, work done here), declared if only the Creator says so. It is not the Creator's **Verification**.

**Tax data** (`tax_profile`, _Datos fiscales_):
The RFC (Mexican tax ID) and other data needed to invoice and withhold for a **Creator** or a **Brand**. Always private and separate from the public profile.
_Avoid_: Billing data, fiscal profile

### Money

**Charge** (`charge`, _Cobro_):
Money that the platform charges to a **Brand**'s card: a week or the videos of a **Contract**, a **View bonus** or a **Subscription charge**. What the **Creator** receives is never a Charge.
_Avoid_: Using it for what the Creator is paid

**Payout account** (`creator_payout_account`, _Cuenta de pago_):
A Stripe account in a **Creator**'s name, where their money waits frozen and from which it goes to their bank.
_Avoid_: Balance, wallet

**Payout** (`payout`, _Pago a banco_):
A **Movement** that takes money from a **Creator**'s **Payout account** to their bank.
_Avoid_: Withdrawal, deposit

**Settlement** (`settlement`, _Liquidación_):
The closing of a validated **Period**: how much the **Creator** receives (what was validated minus **Withholding**, **Fee** and **Holdback**) and how much goes back to the **Brand**. It has its own **Breakdown**.
_Avoid_: Cutoff, final payment

**Release** (_Liberación_):
The moment when the frozen money of a **Period** leaves with a **Payout**: 48 hours after **Validation**, if there is no **Objection**.
_Avoid_: Withdrawal, unlock

**Base pay** (`base_pay`, _Pago base_):
What the **Creator** earns for their work before **Add-ons**: their **Price** plus the **Brand bonus**, per video or per month.
_Avoid_: Rate, Contract price

**Agreed pay** (`agreed_pay`, _Pago pactado_):
**Base pay** plus **Add-ons**, without VAT and before **Fees**. Both Fees are calculated on it.
_Avoid_: Contract amount, total

**Fee** (`brand_fee`, `creator_fee`, _Comisión_):
The percentage of the **Agreed pay** that the platform earns. There are two: the **Brand**'s, added to what it pays, and the **Creator**'s, deducted from what they receive and lower at higher **Levels**.
_Avoid_: Stripe fee (that is what Stripe charges, not the platform), commission

**Processing** (`processing_fee`, _Procesamiento_):
What the platform charges the **Brand** to cover what Stripe charges for the card. It is not platform revenue, and it is not the same number that Stripe charged.
_Avoid_: Stripe fee, card surcharge

**Fixed fee** (`fixed_fee`, _Cargo fijo_):
A fixed amount that the platform charges the **Brand** on a small **Classic UGC** **Contract**. It is platform revenue without being a **Fee**.
_Avoid_: Charge, dues

**Withholding** (`vat_withheld`, _Retención_):
The part of the VAT on their pay that the platform deducts from a **Creator** by law and hands to the SAT (the Mexican tax authority): half with an RFC, all of it without one.
_Avoid_: Using it for the 10% **Holdback**

**Holdback** (`holdback`, _Reserva_):
10% of a **Creator**'s validated pay in their first 3 **Contracts**. It stays frozen in their Stripe account and is paid 4 weeks later. If they abandon, it goes to the **Brand**.
_Avoid_: Withholding, guarantee, deposit, fine

**Breakdown** (`breakdown`, _Desglose_):
An immutable record of what makes up a charge or a payment: **Agreed pay**, **Fees**, **Processing**, VAT, **Withholding** and **Holdback**, with the rates applied and the result already rounded.
_Avoid_: Calculation, payment summary

**Obligation** (`obligation`, _Obligación_):
Anything that makes money move: a **Period**, a **Subscription charge** or a **Referral bonus**. Every **Movement** is split among one or more Obligations.
_Avoid_: Charge, debt, concept

**Movement** (`money_movement`, _Movimiento_):
An immutable record of money that really moved in Stripe: charge, transfer, reversal, refund, payout or **Chargeback**. A correction is a new Movement, never an edit.
_Avoid_: Transaction, payment, balance

**Chargeback** (`chargeback`, _Contracargo_):
A **Movement** in which the **Brand**'s bank returns a charge that the Brand disowned, without asking the platform.
_Avoid_: Dispute

**Allocation** (`movement_allocation`, _Asignación_):
The part of a **Movement** that belongs to an **Obligation**. A payout that covers three **Periods** has three Allocations.
_Avoid_: Payment application, reconciliation

**Charge currency** (`charge_currency`, _Moneda de cobro_):
The currency in which the **Brand** is charged (MXN or USD). What the **Creator** receives is always in MXN.

**Tax document** (`tax_document`, _Comprobante fiscal_):
A document valid before the SAT that the platform issues: an invoice or a withholding certificate. A correction is a new document that replaces the previous one.
_Avoid_: Invoice (only one kind of tax document), CFDI as the name of the entity

**Withholding certificate** (`withholding_certificate`, _Comprobante de retención_):
A monthly **Tax document** for a **Creator** that covers the **Withholding** on all their payments of the month, with one line per operation.
_Avoid_: Withholding statement

### Plans and rates

**Plan** (`plan`, _Plan_):
The kind of **Subscription** that a **Brand** chooses (Basic, Growth, Scale), with its limits and prices. It is versioned: a change of price or limit publishes a new version.
_Avoid_: Membership, package

**Subscription charge** (`subscription_charge`, _Cobro de suscripción_):
Each charge of a **Subscription** for a term of 1, 6 or 12 months. It is an **Obligation**.

**Subscription** (`subscription`, _Suscripción_):
A **Brand**'s recurring payment for a specific version of a **Plan**, for 1, 6 or 12 months.

**Rate card** (`rate_card`, _Tabla de tarifas_):
The prices, bands, floors and fees per **Level** that the platform sets, plus the minimum of a **Canvas** **Campaign**. Each Level has a standard price, prefilled in the Campaign; a band, in which the **Creator** chooses the price they get paid; and a floor, which the **Brand** cannot go below. It is never edited: each revision publishes a new version with an effective date.
_Avoid_: Price list, tariff

**Level** (`level`, _Nivel_):
The category of a **Creator** (Bronze, Silver, Gold). It defines which **Campaigns** they can enter, the band in which they choose their **Price**, their **Fee** and how many **Contracts** they can have at once.
_Avoid_: Rank, tier, category

### Compliance

**Warning** (`warning`, _Aviso_):
A sanction recorded against a **Creator** for a breach, placed on a step from 1 to 5 with growing consequences. Step 4 is a 90-day suspension and step 5 is a permanent ban.
_Avoid_: Strike, foul, penalty

**Appeal** (`appeal`, _Apelación_):
A **Creator**'s request for an **Admin** to review a **Warning**. At most one per Warning.

**Justified day** (`justified_day`, _Día justificado_):
A day of a **Contract** on which the **Creator** does not deliver for health or another justified cause. It is not charged, it moves to the end and it causes no **Warning**.
_Avoid_: Excused absence, leave

**Ambassador** (`ambassador`, _Embajadora_):
A **Creator** who records 2 approved videos in a month promoting the platform and earns a discount on their fees of that month.
_Avoid_: Promoter, affiliate

**Referral bonus** (`referral_bonus`, _Bono por referido_):
A one-time payment from the platform to a **Creator** for a **Brand** that signed up with their referral link and has paid its first validated **Period**. It is an **Obligation**. It is paid to their bank with the platform's money, never as balance, points or a discount.
_Avoid_: Referral commission, reward

### Campaigns and contracts

**Campaign** (`campaign`, _Campaña_):
A call that a **Brand** publishes with its brief, requirements and **Offered rate**, which several **Creators** can join.
_Avoid_: Project, brief (the brief is one part of the campaign)

**Offered rate** (`offered_amount`, _Tarifa_):
The reference amount that the **Brand** publishes in a **Campaign**, prefilled with the standard price of the minimum **Level**. It is not what is charged: each **Creator**'s **Price** is.
_Avoid_: Offer, Campaign price

**Price** (`proposed_amount`, _Precio_):
The amount that a **Creator** chooses inside the band of their **Level** when applying or answering an **Invitation**. It is what they get paid if the **Brand** accepts them, with no counteroffer.
_Avoid_: Proposal, counteroffer, quote

**Brand bonus** (`brand_bonus`, _Bono de la Marca_):
An amount that the **Brand** adds, visible to everyone, to the **Price** of each **Creator** in a **Campaign**. It is the only way for the Brand to pay more.
_Avoid_: Visible bonus, bonus on its own, tip

**Open campaign** (_Campaña abierta_):
A **Campaign** that accepts **Applications**. It is what the plan's "open campaigns" limit counts.

**Candidacy** (`candidacy`, _Candidatura_):
The single link between a **Creator** and a **Campaign** before signing. It starts as an **Application** or an **Invitation**, and every **Contract** comes from a Candidacy that both sides accepted.
_Avoid_: Match

**Application** (_Postulación_):
A **Candidacy** that the **Creator** starts.

**Invitation** (_Invitación_):
A **Candidacy** that the **Brand** starts with a specific **Creator**. The Creator answers with their **Price**, and the Brand accepts it or not.
_Avoid_: "Accepting an Invitation" (the Creator answers it; the Brand is the one who accepts)

**Contract** (`contract`, _Contrato_):
A signed agreement between a **Brand** and a **Creator** inside a **Campaign**.
_Avoid_: Agreement, collaboration

**Active contract** (_Contrato activo_):
A signed **Contract** that takes up a place in a limit. The "active campaigns" limit of the **Brand**'s **Plan** counts the ones in progress and the paused ones. The **Creator**'s cap per **Level** counts only the ones in progress.
_Avoid_: Active campaign

**Replacement** (_Reemplazo_):
A new **Contract** with another **Creator** that takes the place of one that was not fulfilled, and points to the original Contract.
_Avoid_: Substitution, stand-in

**Classic UGC** (`classic`, _UGC clásico_):
A type of **Contract** that pays a price per video delivered as a file.

**Canvas** (`canvas`, _Canvas_):
A type of **Contract** that pays a monthly base, charged by the week, plus a **View bonus**, for videos that the **Creator** publishes on social accounts. A Canvas month is 30 days: 4 full weeks and 2 days, which are paid in proportion.

**View bonus** (`bonus`, _Bono por vistas_):
The variable payment of a **Canvas** **Contract**, based on the validated views of its **Publications**, at a price per thousand views and with a cap. It is a **Period** of its own, charged at the end.
_Avoid_: Canvas bonus, bonus on its own

**Period** (`period`, _Periodo_):
A stretch of a **Contract** with its own cycle of validation and release. It is an **Obligation**. **Canvas** has one per week plus one for the bonus; **Classic UGC** has one per video.
_Avoid_: Week (a Period is not always a week), cycle

**Add-on** (`add_on`, _Servicio adicional_):
Something the **Brand** asks for besides the video, which raises the price by a percentage: the right to use the video in paid ads, the raw footage, urgent delivery or exclusivity. The increase is pay for the **Creator**. The **Rate card** sets its percentage.
_Avoid_: Extra, upgrade

### Deliveries and validation

**Deliverable** (`deliverable`, _Entrega_):
Each video that the **Creator** owes under a **Contract**, tied to the **Period** in which it is validated.
_Avoid_: Video, piece, content

**Version** (`deliverable_version`, _Versión_):
Each file uploaded for a **Classic UGC** **Deliverable**. The first one is the original, and each round of changes adds another.
_Avoid_: Revision, attempt

**Publication** (`publication`, _Publicación_):
The video of a **Canvas** **Deliverable** once it is published on a social account, identified by its link.
_Avoid_: Post

**Approval** (_Aprobación_):
The **Brand**'s sign-off on a **Classic UGC** **Version**. It can happen on its own when the deadline passes. It does not exist in **Canvas**.
_Avoid_: Validation, acceptance

**Validation** (_Validación_):
The decision that a **Deliverable** meets the **Contract** and gets paid. In **Classic UGC** the **Brand**'s **Approval** gives it; in **Canvas** the platform gives it at the end of each week. It opens the 48 hours for an **Objection**.
_Avoid_: Approval, verification

**View reading** (`view_reading`, _Lectura de vistas_):
An immutable measurement of the views of a **Publication** at a given moment.
_Avoid_: Snapshot, metric

**Objection** (`objection`, _Objeción_):
A **Brand**'s claim about a **Period**, with a reason from the **Contract** and what it objects to: **Deliverables**, or **Publications** whose views should not count when the Period is a **View bonus**. An **Admin** resolves it.
_Avoid_: Dispute, complaint
