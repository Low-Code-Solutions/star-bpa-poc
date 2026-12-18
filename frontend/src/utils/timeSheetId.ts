const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-/i;

/** "TS-" and the first 8 characters of the line id (a UUID), as the Time sheets list shows it (BPA-142); any other id is shown as it is. */
export const shortId = (id: string) => (UUID.test(id) ? `TS-${id.slice(0, 8).toUpperCase()}` : id);
