# Onboarding and future matching data

Clerk 7 is installed. The account entry is `/auth/candidate` or `/auth/employer`. Each page renders Clerk `<SignIn withSignUp />`, so an existing person signs in and a new person can register in the same component. Google, Facebook, email, and X appear only when those strategies are turned on in the Clerk Dashboard. The app does not draw a button for a provider Clerk has not enabled.

After authentication, Clerk returns to `/auth/candidate/continue` or `/auth/employer/continue`. The path is the account intent. It is not permission. If that membership already exists, `resolveAccount` opens the matching dashboard. If it does not, the setup form is shown. Membership is created only when that form validates and is saved. A hidden field cannot choose the other account, because candidate and employer completion are separate server actions.

## Clerk Dashboard

Turn on email, Google, Facebook, and X (Twitter v2) under social connections. Development instances can use Clerk shared credentials for some providers. Production Facebook and X need the provider's own app id and secret entered in Clerk. Do not put those secrets in the repository.

## Profile data

Candidate profiles keep the original search fields and add structured `details`: skills with the original label and a normalized name, employment history, education, certifications, and work preferences. `taxonomyId` is reserved and stored as null. The app does not call ESCO during registration. ESCO's API is the intended later source for occupation and skill identifiers: https://esco.ec.europa.eu/en/use-esco/use-esco-services-api

Phone, email, and the resume stay behind the existing subscription gate. Skills and work history are safe to show publicly. Search still uses the existing category, field, qualification, county, and skill-name list.

Employer records keep organization, county, and about, and add company, contact, and hiring-preference fields. Saving a company does not start a subscription. A logo is an image checked with the same rules as a profile photo and is served from the public logo route.

Completion on each dashboard counts meaningful sections. A candidate is not described as ready for future matching until contact, profession, and at least one skill are present. Optional history and documents can be empty.

No matching engine, embeddings, or hiring decision is implemented. Future matching can filter on the structured fields, compare text, and explain the overlap. It must not rank people by sensitive personal characteristics.
