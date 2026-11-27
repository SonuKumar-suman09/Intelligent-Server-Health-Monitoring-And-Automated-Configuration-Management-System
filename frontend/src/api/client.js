const API_BASE = import.meta.env.VITE_API_BASE_URL || "";

async function fetchJson(path, options = {}) {
  const { token, headers = {}, timeoutMs = 15000, ...rest } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const mergedHeaders = {
    ...(rest.body ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...headers
  };

  try {
    const res = await fetch(`${API_BASE}${path}`, {
      headers: mergedHeaders,
      signal: controller.signal,
      ...rest
    });
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const errBody = await res.json();
        detail = errBody?.error?.message || detail;
      } catch {
        // ignore non-JSON error body
      }
      throw new Error(detail);
    }
    return await res.json();
  } catch (err) {
    if (err.name === "AbortError") {
      throw new Error("Request timed out while waiting for Flask backend");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export const apiClient = {
  getHealth: () => fetchJson("/api/health"),
  getOverview: () => fetchJson("/api/dashboard/overview"),
  getServers: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.role) qs.set("role", params.role);
    if (params.status) qs.set("status", params.status);
    if (params.search) qs.set("search", params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return fetchJson(`/api/servers${suffix}`);
  },
  getActivities: (limit = 50, params = {}) => {
    const qs = new URLSearchParams({ limit: String(limit) });
    if (params.technology) qs.set("technology", params.technology);
    if (params.search) qs.set("search", params.search);
    return fetchJson(`/api/activities?${qs.toString()}`);
  },
  verifyOperatorToken: (token) =>
    fetchJson("/api/auth/verify", { method: "POST", body: JSON.stringify({ token }) }),
  getSoftwareCatalog: () => fetchJson("/api/software/catalog"),
  getSoftwareNodes: () => fetchJson("/api/software/nodes", { timeoutMs: 25000 }),
  previewDeployment: (payload, token) =>
    fetchJson("/api/deployments/preview", {
      method: "POST",
      body: JSON.stringify(payload),
      token,
      timeoutMs: 30000
    }),
  approveDeployment: (actionId, payload, token) =>
    fetchJson(`/api/deployments/${actionId}/approve`, {
      method: "POST",
      body: JSON.stringify(payload),
      token
    }),
  executeDeployment: (actionId, token) =>
    fetchJson(`/api/deployments/${actionId}/execute`, {
      method: "POST",
      token,
      timeoutMs: 120000
    }),
  getDeploymentStatus: (actionId) => fetchJson(`/api/deployments/${actionId}`),
  getDeploymentHistory: (limit = 25) => fetchJson(`/api/deployments/history?limit=${limit}`),
  getDockerContainers: (includeExternal = false) =>
    fetchJson(`/api/docker/containers?include_external=${includeExternal}&include_stats=true`, {
      timeoutMs: 20000
    }),
  getContainerLogs: (name) => fetchJson(`/api/docker/containers/${name}/logs`),
  controlContainer: (name, action, token) =>
    fetchJson(`/api/docker/containers/${name}/${action}`, {
      method: "POST",
      token,
      timeoutMs: 25000
    }),
  getTerraformOverview: () => fetchJson("/api/terraform/overview"),
  getTerraformFiles: () => fetchJson("/api/terraform/files"),
  getTerraformGraph: () => fetchJson("/api/terraform/graph"),
  runTerraformPlan: (token) =>
    fetchJson("/api/terraform/plan", { method: "POST", token, timeoutMs: 60000 }),
  streamTerraformPlan: async (token, onEvent, onError) => {
    try {
      const res = await fetch(`${API_BASE}/api/terraform/plan/stream`, {
        headers: {
          Authorization: `Bearer ${token}`,
          "X-Operator-Token": token,
        },
      });
      if (!res.ok) {
        let msg = `HTTP ${res.status}`;
        try {
          const err = await res.json();
          msg = err?.error?.message || msg;
        } catch {}
        throw new Error(msg);
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        buffer = lines.pop();
        for (const block of lines) {
          const dataLine = block.split("\n").find((l) => l.startsWith("data: "));
          if (dataLine) {
            try {
              const parsed = JSON.parse(dataLine.replace(/^data:\s*/, ""));
              onEvent(parsed);
            } catch (e) {
              console.warn("Failed to parse SSE line", e);
            }
          }
        }
      }
    } catch (err) {
      if (onError) onError(err);
      else throw err;
    }
  },
  getPuppetOverview: () => fetchJson("/api/puppet/overview", { timeoutMs: 20000 }),
  runPuppetNoop: (nodeName, token) =>
    fetchJson(`/api/puppet/noop/${nodeName}`, { method: "POST", token, timeoutMs: 60000 }),
  runPuppetApply: (nodeName, token) =>
    fetchJson(`/api/puppet/apply/${nodeName}`, {
      method: "POST",
      body: JSON.stringify({ approved: true }),
      token,
      timeoutMs: 120000
    }),
  getNagiosOverview: () => fetchJson("/api/nagios/overview", { timeoutMs: 20000 }),
  getJenkinsOverview: () => fetchJson("/api/jenkins/overview"),
  getJenkinsConsole: (jobName, buildNum) =>
    fetchJson(`/api/jenkins/jobs/${encodeURIComponent(jobName)}/builds/${buildNum}/console`),
  triggerJenkinsBuild: (jobName, token) =>
    fetchJson(`/api/jenkins/jobs/${encodeURIComponent(jobName)}/build`, { method: "POST", token }),
  getRecommendations: () => fetchJson("/api/recommendations"),
  getSettings: () => fetchJson("/api/settings")
};
