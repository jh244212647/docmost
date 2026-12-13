import { BadRequestException, ConflictException } from '@nestjs/common';
import { ExcalidrawLibraryService } from './excalidraw-library.service';
import { SaveExcalidrawLibraryDto } from './dto/excalidraw-library.dto';

const workspace = { id: 'workspace-id' } as any;
const user = { id: 'user-id' } as any;

const item = (overrides: Record<string, unknown> = {}) => ({
  id: 'shape-1',
  status: 'unpublished',
  created: 1,
  elements: [{ id: 'element-1', type: 'rectangle' }],
  ...overrides,
});

function setup(row?: { library: unknown; version: number; seeded: boolean }) {
  const inserted: Record<string, any>[] = [];
  const updated: Record<string, any>[] = [];
  let matched = 1;
  const db = {
    selectFrom: () => ({
      selectAll: () => ({
        where: () => ({ executeTakeFirst: async () => row }),
      }),
    }),
    insertInto: () => ({
      values: (values: Record<string, any>) => ({
        execute: async () => {
          inserted.push(values);
        },
      }),
    }),
    updateTable: () => ({
      set: (values: Record<string, any>) => ({
        where: () => ({
          where: () => ({
            executeTakeFirst: async () => {
              updated.push(values);
              return { numUpdatedRows: BigInt(matched) };
            },
          }),
        }),
      }),
    }),
  };
  const service = new ExcalidrawLibraryService(db as any);
  return {
    service,
    inserted,
    updated,
    setMatched: (rows: number) => {
      matched = rows;
    },
  };
}

const save = (library: unknown[], version: number) =>
  ({ library, version }) as SaveExcalidrawLibraryDto;

describe('ExcalidrawLibraryService', () => {
  describe('get', () => {
    it('is an empty library at version 0 for a workspace that has none', async () => {
      const { service } = setup();
      await expect(service.get(workspace)).resolves.toEqual({
        library: [],
        version: 0,
        seeded: false,
      });
    });

    it('is what the workspace has', async () => {
      const { service } = setup({ library: [item()], version: 3, seeded: true });
      await expect(service.get(workspace)).resolves.toEqual({
        library: [item()],
        version: 3,
        seeded: true,
      });
    });
  });

  describe('save', () => {
    it('creates the library of a workspace at version 1', async () => {
      const { service, inserted } = setup();
      await expect(service.save(workspace, user, save([item()], 0))).resolves
        .toEqual({ version: 1 });

      expect(inserted).toHaveLength(1);
      expect(inserted[0]).toMatchObject({
        workspaceId: workspace.id,
        updatedById: user.id,
        version: 1,
        seeded: true,
        library: [item()],
      });
    });

    it('refuses to create a library against a version that is not 0', async () => {
      const { service, inserted } = setup();
      await expect(
        service.save(workspace, user, save([item()], 2)),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(inserted).toHaveLength(0);
    });

    it('writes the next version over the one that was read', async () => {
      const { service, updated } = setup({
        library: [],
        version: 4,
        seeded: true,
      });
      await expect(service.save(workspace, user, save([item()], 4))).resolves
        .toEqual({ version: 5 });

      expect(updated).toHaveLength(1);
      expect(updated[0]).toMatchObject({
        version: 5,
        seeded: true,
        updatedById: user.id,
        library: [item()],
      });
    });

    it('refuses a write against a version that is no longer current', async () => {
      const { service, setMatched } = setup({
        library: [],
        version: 4,
        seeded: true,
      });
      setMatched(0);
      await expect(
        service.save(workspace, user, save([item()], 3)),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('keeps a name, shortened to what a name can be', async () => {
      const { service, inserted } = setup();
      await service.save(
        workspace,
        user,
        save([item({ name: 'x'.repeat(300) })], 0),
      );
      expect(inserted[0].library[0].name).toBe('x'.repeat(255));
    });

    it('keeps a link an element opens, and drops one it does not', async () => {
      const { service, inserted } = setup();
      await service.save(
        workspace,
        user,
        save(
          [
            item({
              elements: [
                { id: 'a', type: 'rectangle', link: 'https://example.com/a' },
                { id: 'b', type: 'rectangle', link: 'javascript:alert(1)' },
                { id: 'c', type: 'rectangle' },
              ],
            }),
          ],
          0,
        ),
      );
      expect(inserted[0].library[0].elements).toEqual([
        { id: 'a', type: 'rectangle', link: 'https://example.com/a' },
        { id: 'b', type: 'rectangle' },
        { id: 'c', type: 'rectangle' },
      ]);
    });

    it.each([
      ['not an item', 'shape'],
      ['no id', item({ id: undefined })],
      ['an empty id', item({ id: '' })],
      ['an id too long', item({ id: 'x'.repeat(129) })],
      ['a status that is not one', item({ status: 'draft' })],
      ['no creation time', item({ created: 'yesterday' })],
      ['elements that are not a list', item({ elements: {} })],
      [
        'more elements than a shape can hold',
        item({
          elements: Array.from({ length: 501 }, (_, index) => ({
            id: `e${index}`,
            type: 'rectangle',
          })),
        }),
      ],
      [
        'an element without a type',
        item({ elements: [{ id: 'e1' }] }),
      ],
      ['an element that is not one', item({ elements: [null] })],
    ])('refuses a library with %s', async (_case, library) => {
      const { service, inserted } = setup();
      await expect(
        service.save(workspace, user, save([library], 0)),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(inserted).toHaveLength(0);
    });

    it('refuses a library that is too large', async () => {
      const { service, inserted } = setup();
      const library = [
        item({
          elements: [{ id: 'e1', type: 'rectangle', note: 'x'.repeat(9_000_000) }],
        }),
      ];
      await expect(
        service.save(workspace, user, save(library, 0)),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(inserted).toHaveLength(0);
    });
  });
});
