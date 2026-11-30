export interface ProjectInfo {
  name: string;
  stage: "scaffold";
  businessReady: boolean;
  database: "PostgreSQL";
  protocol: "MQTT 5.0";
  topics: string[];
}

// Same-origin API: Vite proxy in development, Nginx in Compose.
export async function getProjectInfo(
  signal: AbortSignal,
): Promise<ProjectInfo> {
  const response = await fetch("/api/v1/project", { signal });
  if (!response.ok) throw new Error("项目 API 暂不可用");
  const result: unknown = await response.json();
  if (
    typeof result !== "object" ||
    result === null ||
    !("stage" in result) ||
    result.stage !== "scaffold" ||
    !("topics" in result) ||
    !Array.isArray(result.topics) ||
    result.topics.length !== 6
  )
    throw new Error("项目 API 契约不匹配");
  return result as ProjectInfo;
}
