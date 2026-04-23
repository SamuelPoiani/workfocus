function buildRule(domain: string, index: number): chrome.declarativeNetRequest.Rule {
  return {
    action: {
      type: chrome.declarativeNetRequest.RuleActionType.BLOCK
    },
    condition: {
      requestDomains: [domain],
      resourceTypes: [
        chrome.declarativeNetRequest.ResourceType.MAIN_FRAME,
        chrome.declarativeNetRequest.ResourceType.SUB_FRAME
      ]
    },
    id: 1_000 + index,
    priority: 1
  };
}

export function buildBlockingRules(domains: string[]): chrome.declarativeNetRequest.Rule[] {
  return domains.map((domain, index) => buildRule(domain, index));
}

async function removeAllDynamicRules(): Promise<void> {
  const existingRules = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = existingRules.map((rule) => rule.id);

  if (removeRuleIds.length === 0) {
    return;
  }

  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds });
}

export async function clearBlockingRules(): Promise<void> {
  await removeAllDynamicRules();
}

export async function replaceBlockingRules(domains: string[]): Promise<void> {
  const existingRules = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = existingRules.map((rule) => rule.id);
  const addRules = buildBlockingRules(domains);

  await chrome.declarativeNetRequest.updateDynamicRules({
    addRules,
    removeRuleIds
  });
}
