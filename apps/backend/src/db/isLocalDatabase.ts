const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** True only when the connection string can reach nothing but this machine. */
export function isLocalDatabase(connectionString: string): boolean {
  const url = new URL(connectionString);
  // pg lets a `host` query parameter override the hostname, so it has to be local too.
  return [url.hostname, ...url.searchParams.getAll("host")].every((host) => LOCAL_HOSTS.has(host));
}
