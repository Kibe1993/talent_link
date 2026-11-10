import type { CategoryId } from "./types";

export const categories: {
  id: CategoryId;
  title: string;
  blurb: string;
  fields: { name: string; rate: string }[];
}[] = [
  {
    id: "artisans",
    title: "Artisans",
    blurb: "Skilled craftspeople and manual workers",
    fields: [
      { name: "Electricians", rate: "Ksh 20+" },
      { name: "Plumbers", rate: "Ksh 20+" },
      { name: "Carpenters", rate: "Ksh 20+" },
      { name: "Mechanics", rate: "Ksh 20+" },
    ],
  },
  {
    id: "professionals",
    title: "Professionals",
    blurb: "Degree holders and certified professionals",
    fields: [
      { name: "Engineers", rate: "Ksh 100+" },
      { name: "Doctors", rate: "Ksh 200+" },
      { name: "Accountants", rate: "Ksh 100+" },
      { name: "Architects", rate: "Ksh 200+" },
    ],
  },
  {
    id: "informal",
    title: "Informal Laborers",
    blurb: "Entry-level service providers",
    fields: [
      { name: "House Managers", rate: "Ksh 5" },
      { name: "Shamba Helps", rate: "Ksh 5" },
      { name: "Watchmen", rate: "Ksh 5" },
      { name: "Cleaners", rate: "Ksh 5" },
    ],
  },
  {
    id: "side",
    title: "Side Services",
    blurb: "Additional service providers",
    fields: [
      { name: "Drivers", rate: "Variable" },
      { name: "Photographers", rate: "Variable" },
      { name: "Caterers", rate: "Variable" },
      { name: "Event Planners", rate: "Variable" },
    ],
  },
];

export const qualifications = [
  "No formal certificate",
  "Trade test",
  "Certificate",
  "Diploma",
  "Bachelor's degree",
  "Master's degree",
  "PhD",
] as const;

export const rateLabels = ["Ksh 5", "Ksh 20+", "Ksh 100+", "Ksh 200+", "Variable"] as const;

export const counties = [
  "Mombasa",
  "Kwale",
  "Kilifi",
  "Tana River",
  "Lamu",
  "Taita Taveta",
  "Garissa",
  "Wajir",
  "Mandera",
  "Marsabit",
  "Isiolo",
  "Meru",
  "Tharaka-Nithi",
  "Embu",
  "Kitui",
  "Machakos",
  "Makueni",
  "Nyandarua",
  "Nyeri",
  "Kirinyaga",
  "Murang'a",
  "Kiambu",
  "Turkana",
  "West Pokot",
  "Samburu",
  "Trans Nzoia",
  "Uasin Gishu",
  "Elgeyo-Marakwet",
  "Nandi",
  "Baringo",
  "Laikipia",
  "Nakuru",
  "Narok",
  "Kajiado",
  "Kericho",
  "Bomet",
  "Kakamega",
  "Vihiga",
  "Bungoma",
  "Busia",
  "Siaya",
  "Kisumu",
  "Homa Bay",
  "Migori",
  "Kisii",
  "Nyamira",
  "Nairobi",
];

export function isCategory(value: string): value is CategoryId {
  return categories.some((category) => category.id === value);
}

export function fieldsFor(categoryId: string) {
  return categories.find((category) => category.id === categoryId)?.fields ?? [];
}

export function fieldBelongs(categoryId: string, field: string) {
  return fieldsFor(categoryId).some((item) => item.name === field);
}

export function categoryTitle(categoryId: string) {
  return categories.find((category) => category.id === categoryId)?.title ?? categoryId;
}
