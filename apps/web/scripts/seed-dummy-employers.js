#!/usr/bin/env node
const fs = require("fs");
const path = require("path");

const storePath = path.join(__dirname, "..", "data", "store.json");
const db = JSON.parse(fs.readFileSync(storePath, "utf8"));
const now = new Date().toISOString();

const employers = [
  { id: "emp-safcom", name: "Safcom Solutions Ltd", email: "hr@safcomsolutions.ke", county: "Nairobi", industry: "Technology", about: "A leading technology company providing digital solutions across East Africa.", org: "Safcom Solutions Ltd" },
  { id: "emp-greenleaf", name: "Greenleaf Agribusiness", email: "careers@greenleaf.co.ke", county: "Nakuru", industry: "Agriculture", about: "Agribusiness company specializing in sustainable farming and export of horticultural products.", org: "Greenleaf Agribusiness" },
  { id: "emp-buildright", name: "BuildRight Construction", email: "jobs@buildright.ke", county: "Mombasa", industry: "Construction", about: "Construction firm delivering residential and commercial projects across the coastal region.", org: "BuildRight Construction" },
];

let addedEmployers = 0;
for (const e of employers) {
  if (db.users.find((u) => u.id === e.id)) continue;
  db.users.push({
    id: e.id, email: e.email, name: e.name, passwordHash: "clerk", role: "employer",
    createdAt: now,
    memberships: [{ id: "mem-" + e.id, accountType: "employer", status: "active", createdAt: now }],
    activeAccount: "employer", accountReview: false,
  });
  db.employerProfiles.push({
    userId: e.id, organization: e.org, county: e.county, about: e.about,
    details: { industry: e.industry, website: "", contactName: e.name, contactEmail: e.email, logoFile: null },
  });
  addedEmployers++;
}

const jobs = [
  { id: "job-1", employerId: "emp-safcom", employerName: "Safcom Solutions Ltd", title: "Senior Frontend Developer", category: "professionals", field: "Software Development", county: "Nairobi", qualification: "Bachelor's degree", description: "We are looking for a senior frontend developer with experience in React and TypeScript to lead our web team.", employmentType: "full-time", skills: ["React", "TypeScript", "Next.js", "CSS"], experienceMinYears: 5, applicationDeadline: "2026-12-31" },
  { id: "job-2", employerId: "emp-safcom", employerName: "Safcom Solutions Ltd", title: "DevOps Engineer", category: "professionals", field: "Infrastructure", county: "Nairobi", qualification: "Bachelor's degree", description: "Manage cloud infrastructure, CI/CD pipelines, and deployment automation for our platforms.", employmentType: "full-time", skills: ["AWS", "Docker", "Kubernetes", "CI/CD"], experienceMinYears: 3, applicationDeadline: "2026-12-31" },
  { id: "job-3", employerId: "emp-greenleaf", employerName: "Greenleaf Agribusiness", title: "Farm Manager", category: "informal", field: "Farm Management", county: "Nakuru", qualification: "Diploma", description: "Oversee day-to-day operations of our 50-acre farm including staff management and crop planning.", employmentType: "full-time", skills: ["Farm management", "Crop planning", "Staff supervision"], experienceMinYears: 4, applicationDeadline: "2026-12-20" },
  { id: "job-4", employerId: "emp-greenleaf", employerName: "Greenleaf Agribusiness", title: "Quality Control Officer", category: "professionals", field: "Quality Assurance", county: "Nakuru", qualification: "Diploma", description: "Ensure export-grade quality standards for horticultural products destined for European markets.", employmentType: "contract", skills: ["Quality control", "Food safety", "Export standards"], experienceMinYears: 2, applicationDeadline: "2026-12-25" },
  { id: "job-5", employerId: "emp-buildright", employerName: "BuildRight Construction", title: "Site Supervisor", category: "artisans", field: "Construction", county: "Mombasa", qualification: "Trade test", description: "Supervise construction site activities, ensure safety compliance, and coordinate subcontractors.", employmentType: "full-time", skills: ["Site supervision", "Safety compliance", "Team coordination"], experienceMinYears: 3, applicationDeadline: "2026-12-15" },
  { id: "job-6", employerId: "emp-buildright", employerName: "BuildRight Construction", title: "Mason", category: "artisans", field: "Masonry", county: "Mombasa", qualification: "Trade test", description: "Skilled mason needed for residential building projects. Must have experience with both stone and brick work.", employmentType: "casual", skills: ["Stone masonry", "Brick laying", "Plastering"], experienceMinYears: 2, applicationDeadline: null },
  { id: "job-7", employerId: "emp-safcom", employerName: "Safcom Solutions Ltd", title: "Digital Marketing Intern", category: "side", field: "Marketing", county: "Nairobi", qualification: "Certificate", description: "Support the marketing team with social media management, content creation, and analytics reporting.", employmentType: "internship", skills: ["Social media", "Content creation", "Analytics"], experienceMinYears: 0, applicationDeadline: "2026-12-31" },
  { id: "job-8", employerId: "emp-greenleaf", employerName: "Greenleaf Agribusiness", title: "Tractor Operator", category: "artisans", field: "Farm Operations", county: "Nakuru", qualification: "Trade test", description: "Operate and maintain farm tractors and machinery. Valid tractor operating license required.", employmentType: "full-time", skills: ["Tractor operation", "Machinery maintenance"], experienceMinYears: 1, applicationDeadline: null },
];

let addedJobs = 0;
for (const j of jobs) {
  if (db.jobs.find((x) => x.id === j.id)) continue;
  db.jobs.push({ ...j, createdAt: now });
  addedJobs++;
}

fs.writeFileSync(storePath, JSON.stringify(db, null, 2));
console.log(`Added ${addedEmployers} employers and ${addedJobs} jobs to ${storePath}`);