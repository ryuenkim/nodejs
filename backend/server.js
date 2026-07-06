require('dotenv').config();
const bcrypt = require('bcryptjs');
const { sequelize } = require('./config/database');
const db = require('./models');
const app = require('./app');

const PORT = process.env.PORT || 3000;

async function start() {
  try {
    await sequelize.authenticate();
    if (process.env.SKIP_DB_SYNC === 'true') {
      console.log('Database connected. Skipping sequelize.sync because SKIP_DB_SYNC=true');
    } else {
      await sequelize.sync({ alter: true });
      console.log('Database connected and tables synced.');
    }

    const adminEmail = process.env.ADMIN_EMAIL || 'admin@example.com';
    const adminPassword = process.env.ADMIN_PASSWORD || 'admin123';
    const existingAdmin = await db.User.findOne({ where: { email: adminEmail } });
    if (!existingAdmin) {
      const hashedPassword = await bcrypt.hash(adminPassword, 10);
      await db.User.create({ name: 'Admin', email: adminEmail, password: hashedPassword, role: 'admin', is_active: true });
      console.log(`Created default admin user: ${adminEmail}`);
    }

    // Seed default sample items if none exist
    const existingItemsCount = await db.Item.count();
    if (existingItemsCount === 0) {
      const sampleItems = [
        {
          name: 'Ultimate Anime Mystery Box',
          description: 'A curated selection of premium anime figures, keychains, and apparel from hot series like Naruto, Demon Slayer, and Jujutsu Kaisen. Guaranteed 1 authentic scale figure!',
          price: 49.99,
          stock: 25,
          image: null,
          images: []
        },
        {
          name: 'Classic Retro Gaming Pop',
          description: 'Step back in time with vintage gaming collectibles, custom stickers, retro accessories, and classic cartridge goodies. Perfect for 80s and 90s console fans!',
          price: 39.99,
          stock: 15,
          image: null,
          images: []
        },
        {
          name: 'Cosmic Sci-Fi Collector Box',
          description: 'Unbox cosmic wonders from outer space, featuring alien collectibles, starship models, LED trinkets, and exclusive sci-fi comic editions.',
          price: 59.99,
          stock: 10,
          image: null,
          images: []
        },
        {
          name: 'Kawaii Pastels Sweet Box',
          description: 'Super cute stationery, plushies, keychains, and pastel sweet treats from Tokyo. Guaranteed to make your desk 100% more adorable.',
          price: 29.99,
          stock: 30,
          image: null,
          images: []
        }
      ];
      await db.Item.bulkCreate(sampleItems);
      console.log('Seeded default sample mystery boxes.');
    }
  } catch (error) {
    console.warn('Database connection failed. Starting server without DB sync:', error.message);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

start();
