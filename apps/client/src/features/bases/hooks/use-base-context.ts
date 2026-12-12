import { useMemo } from "react";
import { useWorkspaceMembersQuery } from "@/features/workspace/queries/workspace-query";
import type { BaseInfo } from "@/features/bases/types";
import {
  makeContext,
  type BaseContext,
} from "@/features/bases/utils/cells";

/**
 * What the views need to read the fields of a record: the base, the people
 * its person fields can name (the workspace's members, with the people the
 * records already name) and the records its relation fields point at.
 */
export function useBaseContext(info: BaseInfo | undefined): BaseContext | undefined {
  const members = useWorkspaceMembersQuery({ limit: 100 });

  return useMemo(() => {
    if (!info) return undefined;
    const users = new Map((info.users ?? []).map((user) => [user.id, user]));
    for (const member of members.data?.items ?? []) {
      if (users.has(member.id)) continue;
      users.set(member.id, {
        id: member.id,
        name: member.name ?? null,
        email: member.email ?? null,
        avatarUrl: member.avatarUrl ?? null,
      });
    }
    return makeContext({
      properties: info.properties,
      rows: info.rows,
      users: [...users.values()],
      relations: info.relations ?? {},
    });
  }, [info, members.data]);
}
