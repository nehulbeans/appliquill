const BUILT_IN_FIELDS = [
  // Personal
  { key: "firstName", label: "First name", group: "Personal", match: /first name|given name|forename/i },
  { key: "lastName", label: "Last name", group: "Personal", match: /last name|surname|family name/i },
  { key: "fullName", label: "Full name", group: "Personal", match: /full name|legal name|^name$/i },
  { key: "email", label: "Email", group: "Personal", match: /e ?-?mail/i },
  { key: "phone", label: "Phone", group: "Personal", match: /phone|mobile|contact number/i },

  // Address
  { key: "address", label: "Street address", group: "Address", multiline: true, match: /^(?!.*e ?-?mail).*(address|street)/i },
  { key: "city", label: "City", group: "Address", match: /\bcity\b|town/i },
  { key: "state", label: "State / province", group: "Address", match: /\bstate\b|province|region/i },
  { key: "postalCode", label: "Postal / PIN code", group: "Address", match: /zip|postal|pin ?code/i },
  { key: "country", label: "Country", group: "Address", match: /\bcountry\b/i },
  { key: "location", label: "Current location", group: "Address", match: /current location|where are you (based|located)|^location$/i },

  // Professional
  { key: "currentCompany", label: "Current company", group: "Professional", match: /current (company|employer|organi[sz]ation)|present employer|employer name/i },
  { key: "currentTitle", label: "Current job title", group: "Professional", match: /current (job )?(title|role|designation)|job title|designation/i },
  { key: "yearsExperience", label: "Years of experience", group: "Professional", match: /years of (work |relevant |total )?experience|total experience|experience in years|work experience \(years\)/i },
  { key: "noticePeriod", label: "Notice period", group: "Professional", match: /notice period|available to join|earliest start|joining time/i },
  { key: "currentSalary", label: "Current salary / CTC", group: "Professional", match: /current (ctc|salary|compensation)/i },
  { key: "expectedSalary", label: "Expected salary / CTC", group: "Professional", match: /expected (ctc|salary|compensation)|salary expectation/i },
  { key: "workAuthorization", label: "Work authorization", group: "Professional", match: /authori[sz]ed to work|work authori[sz]ation|right to work|visa|sponsorship/i },
  { key: "skills", label: "Skills", group: "Professional", multiline: true, match: /\bskills\b|technologies|tech stack/i },
  { key: "summary", label: "Professional summary", group: "Professional", multiline: true, match: /summary|about (yourself|you|me)|\bbio\b|tell us about/i },

  // Education
  { key: "college", label: "College / university", group: "Education", match: /college|university|school|institution/i },
  { key: "degree", label: "Degree", group: "Education", match: /degree|qualification/i },
  { key: "major", label: "Major / field of study", group: "Education", match: /major|field of study|specialization|branch|discipline/i },
  { key: "graduationYear", label: "Graduation year", group: "Education", match: /graduation|year of passing|passing year/i },
  { key: "gpa", label: "GPA / CGPA", group: "Education", match: /\bgpa\b|cgpa|percentage|grade point/i },

  // Links
  { key: "linkedin", label: "LinkedIn URL", group: "Links", match: /linkedin/i },
  { key: "github", label: "GitHub URL", group: "Links", match: /github/i },
  { key: "portfolio", label: "Portfolio / website", group: "Links", match: /portfolio|personal (website|site)|website|\bblog\b/i }
];

function normalizeKey(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
