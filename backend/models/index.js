const { sequelize } = require('../config/database');
const path = require('node:path');

const db = {};
db.sequelize = sequelize;

const ItemModel = require(path.join(__dirname, 'item.js'))(sequelize, require('sequelize').DataTypes);
const CustomerModel = require(path.join(__dirname, 'customer.js'))(sequelize, require('sequelize').DataTypes);
const UserModel = require(path.join(__dirname, 'user.js'))(sequelize, require('sequelize').DataTypes);
const OrderModel = require(path.join(__dirname, 'order.js'))(sequelize, require('sequelize').DataTypes);
const OrderItemModel = require(path.join(__dirname, 'orderItem.js'))(sequelize, require('sequelize').DataTypes);
const ReviewModel = require(path.join(__dirname, 'review.js'))(sequelize, require('sequelize').DataTypes);
const BoxSerialModel = require(path.join(__dirname, 'boxSerial.js'))(sequelize, require('sequelize').DataTypes);

db.Item = ItemModel;
db.Customer = CustomerModel;
db.User = UserModel;
db.Order = OrderModel;
db.OrderItem = OrderItemModel;
db.Review = ReviewModel;
db.BoxSerial = BoxSerialModel;

if (db.Order && db.OrderItem) {
  db.Order.hasMany(db.OrderItem, { foreignKey: 'order_id', as: 'items' });
  db.OrderItem.belongsTo(db.Order, { foreignKey: 'order_id', as: 'order' });
}

if (db.Item && db.OrderItem) {
  db.OrderItem.belongsTo(db.Item, { foreignKey: 'item_id', as: 'item' });
}

module.exports = db;
