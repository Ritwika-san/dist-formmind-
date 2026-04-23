// src/lib/storage.ts
var StorageService = {
  async getUserProfile() {
    const result = await chrome.storage.sync.get("userProfile");
    return result.userProfile || {};
  },
  async setUserProfile(profile) {
    await chrome.storage.sync.set({ userProfile: profile });
  },
  async getGroqApiKey() {
    const result = await chrome.storage.sync.get("groqApiKey");
    return result.groqApiKey || null;
  },
  async setGroqApiKey(key) {
    await chrome.storage.sync.set({ groqApiKey: key });
  },
  async getOnboardingComplete() {
    const result = await chrome.storage.sync.get("onboardingComplete");
    return result.onboardingComplete || false;
  },
  async setOnboardingComplete() {
    await chrome.storage.sync.set({ onboardingComplete: true });
  },
  async getMCQAnswers(tabId) {
    const key = `mcq_answers_${tabId}`;
    const result = await chrome.storage.local.get(key);
    return result[key] || {};
  },
  async setMCQAnswers(tabId, answers) {
    const key = `mcq_answers_${tabId}`;
    await chrome.storage.local.set({ [key]: answers });
  },
  async getPageContext(tabId) {
    const key = `page_ctx_${tabId}`;
    const result = await chrome.storage.local.get(key);
    return result[key] || null;
  },
  async setPageContext(tabId, ctx) {
    const key = `page_ctx_${tabId}`;
    await chrome.storage.local.set({ [key]: ctx });
  }
};

// src/background/background.ts
var GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
var securityCache = /* @__PURE__ */ new Map();
var CACHE_TTL = 24 * 60 * 60 * 1e3;
async function checkUrlSafety(url) {
  const cached = securityCache.get(url);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.safe;
  }
  const hostname = new URL(url).hostname;
  const knownMalicious = ["phishing-example.com", "malware-site.net"];
  const safe = !knownMalicious.some((h) => hostname.includes(h));
  securityCache.set(url, { safe, timestamp: Date.now() });
  return safe;
}
async function generateMCQWithGroq(pageContext, fields, userProfile, groqApiKey) {
  const simpleFields = ["name", "email", "phone", "city", "country", "address"];
  const fieldAnswers = {};
  for (const field of fields) {
    const fieldNameLower = field.name.toLowerCase();
    const labelLower = field.label.toLowerCase();
    for (const simple of simpleFields) {
      if (fieldNameLower.includes(simple) || labelLower.includes(simple)) {
        if (simple === "name" && userProfile.name) fieldAnswers[field.selector] = userProfile.name;
        if (simple === "email" && userProfile.email) fieldAnswers[field.selector] = userProfile.email;
        if (simple === "phone" && userProfile.phone) fieldAnswers[field.selector] = userProfile.phone;
        if (simple === "city" && userProfile.city) fieldAnswers[field.selector] = userProfile.city;
        if (simple === "country" && userProfile.country) fieldAnswers[field.selector] = userProfile.country;
      }
    }
  }
  const prompt = `You are a form-filling assistant. Generate 4-5 multiple choice questions that help personalize form autofill answers for the following context.

Page: "${pageContext.title}" (${pageContext.url})
Form Type: ${pageContext.formType}
Form Fields: ${fields.map((f) => `${f.label || f.name} (${f.type})`).join(", ")}
User Profile: ${JSON.stringify(userProfile, null, 2)}

For each question:
1. Make it relevant to filling out this specific form
2. Provide 4 answer options
3. Map each answer to which fields it helps fill

Return a JSON object with this exact structure:
{
  "questions": [
    {
      "id": "q1",
      "question": "What is the primary purpose of your application?",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "fieldMapping": ["cover_letter", "objective"]
    }
  ],
  "additionalFieldAnswers": {
    "fieldSelector": "suggested answer based on profile"
  }
}

Only return valid JSON, no markdown.`;
  try {
    const response = await fetch(GROQ_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${groqApiKey}`
      },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.3,
        max_tokens: 1500
      })
    });
    if (!response.ok) {
      throw new Error(`Groq API error: ${response.status}`);
    }
    const data = await response.json();
    const content = data.choices[0].message.content;
    const parsed = JSON.parse(content);
    const additionalAnswers = parsed.additionalFieldAnswers || {};
    return {
      questions: parsed.questions || [],
      fieldAnswers: { ...fieldAnswers, ...additionalAnswers }
    };
  } catch (error) {
    console.error("Groq API error:", error);
    return {
      questions: [
        {
          id: "q1",
          question: "How would you describe your current experience level?",
          options: ["Entry level (0-2 years)", "Mid level (2-5 years)", "Senior (5-10 years)", "Expert (10+ years)"],
          fieldMapping: ["experience", "years_experience"]
        },
        {
          id: "q2",
          question: "What best describes your employment situation?",
          options: ["Currently employed", "Actively job seeking", "Freelancer/Contractor", "Student"],
          fieldMapping: ["employment_status", "availability"]
        }
      ],
      fieldAnswers
    };
  }
}
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "PAGE_SCANNED") {
    const { url } = message.payload;
    const tabId = sender.tab?.id;
    checkUrlSafety(url).then((safe) => {
      if (tabId === void 0) return;
       try {
        if (safe) {
         chrome.action.setBadgeText({ text: "\u2713", tabId });
         chrome.action.setBadgeBackgroundColor({ color: "#3B82F6", tabId });
          } else {
         chrome.action.setBadgeText({ text: "!", tabId });
         chrome.action.setBadgeBackgroundColor({ color: "#EF4444", tabId });
         }
       } catch(e) {}
}).catch(() => {});
    return false;
  }
  if (message.type === "GENERATE_MCQ") {
    const { url, title, fields, formType, userProfile } = message.payload;
    StorageService.getGroqApiKey().then(async (groqApiKey) => {
      if (!groqApiKey) {
        sendResponse({ error: "NO_API_KEY" });
        return;
      }
      try {
        const mcqData = await generateMCQWithGroq(
          { url, title, formType },
          fields,
          userProfile,
          groqApiKey
        );
        sendResponse({ success: true, data: mcqData });
      } catch (error) {
        sendResponse({ error: "GENERATION_FAILED", message: String(error) });
      }
    }).catch((err) => sendResponse({ error: String(err) }));
    return true;
  }
  return false;
});
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === "complete") {
    chrome.action.setBadgeText({ text: "", tabId });
  }
});
//# sourceMappingURL=background.js.map
