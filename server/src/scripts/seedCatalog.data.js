export const SEED_CATEGORIES = [
  {
    name: 'Storage & Crates',
    description: 'Stackable timber crates, heavy-duty olive bins, and brass shelf organization.',
  },
  {
    name: 'Packing & Mailers',
    description: 'Padded kraft parcel envelopes and reinforced paper sealing supplies.',
  },
  {
    name: 'Labels & Scanning',
    description: 'Thermal label rolls and wireless handheld inventory scanners.',
  },
  {
    name: 'Dispatch Hardware',
    description: 'Folding platform hand carts and dockside fulfillment equipment.',
  },
];

export const SEED_PRODUCTS = [
  {
    name: 'Modular Olive Tote Bin',
    description:
      'Latched heavy-duty polypropylene warehouse tote bin rated for dense dry goods, spare parts, and return staging.',
    price: 34.0,
    stock: 26,
    categorySlug: 'storage-crates',
    imageUrl: '/catalog/olive-tote.jpg',
    isActive: true,
  },
  {
    name: 'Padded Kraft Mailer Pack (50ct)',
    description:
      'Self-sealing ribbed brown kraft parcel mailers bundled in 50-unit sets for lightweight e-commerce dispatch.',
    price: 22.5,
    stock: 40,
    categorySlug: 'packing-mailers',
    imageUrl: '/catalog/kraft-mailers.jpg',
    isActive: true,
  },
  {
    name: 'Water-Activated Gummed Tape',
    description:
      'Fiberglass-reinforced brown kraft carton sealing tape designed for tamper-evident corrugated box closures.',
    price: 14.0,
    stock: 0,
    categorySlug: 'packing-mailers',
    imageUrl: '/catalog/gummed-tape.jpg',
    isActive: true,
  },
  {
    name: 'Thermal Shipping Label Roll',
    description:
      'Direct-thermal die-cut 4x6 shipping label roll for high-contrast barcode and carrier manifest printing.',
    price: 19.95,
    stock: 52,
    categorySlug: 'labels-scanning',
    imageUrl: '/catalog/thermal-labels.jpg',
    isActive: true,
  },
  {
    name: 'Wireless USB Barcode Scanner',
    description:
      'Handheld olive-black 2D barcode reader with charging cradle for rapid stockroom cycle counts and intake.',
    price: 89.0,
    stock: 11,
    categorySlug: 'labels-scanning',
    imageUrl: '/catalog/barcode-scanner.jpg',
    isActive: true,
  },
  {
    name: 'Compact Steel Platform Cart',
    description:
      'Foldable powder-coated steel hand truck with silent rubber swivel casters and non-slip deck surface.',
    price: 129.0,
    stock: 7,
    categorySlug: 'dispatch-hardware',
    imageUrl: '/catalog/platform-cart.jpg',
    isActive: true,
  },
  {
    name: 'Weighted Brass Shelf Dividers',
    description:
      'Brushed brass freestanding shelf organizers that keep SKU rows upright across deep stockroom bays.',
    price: 27.5,
    stock: 15,
    categorySlug: 'storage-crates',
    imageUrl: '/catalog/shelf-dividers.jpg',
    isActive: true,
  },
];

/** Maps category slugs to resolved ObjectIds and builds idempotent Product upsert ops. */
export function buildCatalogSeedOperations(categoryIdsBySlug) {
  return SEED_PRODUCTS.map((item) => {
    const categoryId = categoryIdsBySlug.get(item.categorySlug);
    if (!categoryId) {
      throw new Error(`Missing category for slug "${item.categorySlug}"`);
    }
    return {
      filter: { name: item.name },
      doc: {
        name: item.name,
        description: item.description,
        price: item.price,
        stock: item.stock,
        category: categoryId,
        imageUrl: item.imageUrl,
        isActive: item.isActive,
      },
    };
  });
}
