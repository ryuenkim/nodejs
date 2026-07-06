module.exports = (sequelize, DataTypes) => {
  const Item = sequelize.define('Item', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    name: {
      type: DataTypes.STRING,
      allowNull: false
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    price: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false
    },
    stock: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    },
    rarity: {
      type: DataTypes.STRING,
      allowNull: true,
      defaultValue: 'common'
    },
    character_percentages: {
      type: DataTypes.TEXT,
      allowNull: true,
      get() {
        const raw = this.getDataValue('character_percentages');
        return raw ? JSON.parse(raw) : {};
      },
      set(value) {
        this.setDataValue('character_percentages', JSON.stringify(value || {}));
      }
    },
    image: {
      type: DataTypes.STRING,
      allowNull: true
    },
    images: {
      type: DataTypes.TEXT,
      allowNull: true,
      get() {
        const raw = this.getDataValue('images');
        return raw ? JSON.parse(raw) : [];
      },
      set(value) {
        this.setDataValue('images', JSON.stringify(value || []));
      }
    }
  }, {
    tableName: 'items',
    timestamps: true,
    underscored: true
  });

  return Item;
};
