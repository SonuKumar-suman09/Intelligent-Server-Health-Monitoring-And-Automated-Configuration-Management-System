import { useCallback, useEffect, useState } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { apiClient } from "./api/client";
import Layout from "./components/Layout";
import DashboardPage from "./pages/DashboardPage";
import DockerPage from "./pages/DockerPage";
import JenkinsPage from "./pages/JenkinsPage";
import NagiosPage from "./pages/NagiosPage";
import { LogsAuditPage, RecommendationsPage, SettingsPage } from "./pages/OperationsPages";
import PuppetPage from "./pages/PuppetPage";
import SoftwareDeploymentPage from "./pages/SoftwareDeploymentPage";
import TerraformPage from "./pages/TerraformPage";

export default function App() {
  const [apiHealth, setApiHealth] = useState(null);
  const [overview, setOverview] = useState(null);
  const [servers, setServers] = useState([]);
  const [activities, setActivities] = useState([]);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = useCallback(async (searchQuery = "", role = "", status = "") => {
    setLoading(true);
    setError("");
    try {
      const hasServerFilter = Boolean(searchQuery || role || status);
      const [healthRes, overviewRes, serversRes, activitiesRes] = await Promise.all([
        apiClient.getHealth(),
        apiClient.getOverview(),
        hasServerFilter
          ? apiClient.getServers({
              ...(searchQuery ? { search: searchQuery } : {}),
              ...(role ? { role } : {}),
              ...(status ? { status } : {})
            })
          : Promise.resolve(null),
        apiClient.getActivities(25)
      ]);
      setApiHealth(healthRes);
      setOverview(overviewRes);
      setServers(serversRes ? serversRes.servers || [] : overviewRes.servers || []);
      setActivities(activitiesRes.activities || []);
    } catch (err) {
      setError(err.message || "Unable to reach Command Center API");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData(search, roleFilter, statusFilter);
  }, [loadData, search, roleFilter, statusFilter]);

  return (
    <BrowserRouter>
      <Layout apiHealth={apiHealth} lastUpdated={overview?.generated_at}>
        <Routes>
          <Route
            path="/"
            element={
              <DashboardPage
                overview={overview}
                servers={servers}
                activities={activities}
                search={search}
                onSearchChange={setSearch}
                roleFilter={roleFilter}
                onRoleFilterChange={setRoleFilter}
                statusFilter={statusFilter}
                onStatusFilterChange={setStatusFilter}
                loading={loading}
                error={error}
                onRefresh={() => loadData(search, roleFilter, statusFilter)}
              />
            }
          />
          <Route path="/infrastructure" element={<DockerPage />} />
          <Route path="/terraform" element={<TerraformPage />} />
          <Route path="/puppet" element={<PuppetPage />} />
          <Route path="/deployments" element={<SoftwareDeploymentPage />} />
          <Route path="/jenkins" element={<JenkinsPage />} />
          <Route path="/nagios" element={<NagiosPage overview={overview} />} />
          <Route path="/logs" element={<LogsAuditPage activities={activities} />} />
          <Route path="/recommendations" element={<RecommendationsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}
