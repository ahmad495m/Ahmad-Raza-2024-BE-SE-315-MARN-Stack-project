const express = require('express');
const Lead = require('../models/Lead');
const protect = require('../middleware/auth');
const {
  validate,
  createLeadRules,
  updateLeadRules,
  patchStatusRules,
} = require('../middleware/validators');

const router = express.Router();

// All lead routes require authentication
router.use(protect);

// POST /api/leads — Create a new lead
router.post('/', createLeadRules, validate, async (req, res, next) => {
  try {
    const { name, email, phone, company, status, notes } = req.body;

    const lead = await Lead.create({
      name,
      email,
      phone,
      company,
      status,
      notes,
      owner: req.user._id,
    });

    res.status(201).json({
      success: true,
      message: 'Lead created successfully',
      data: { lead },
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/leads — Get all leads with pagination, search, filter
router.get('/', async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const skip = (page - 1) * limit;

    // Build filter
    const filter = { owner: req.user._id };

    // Status filter
    if (req.query.status && req.query.status !== 'All') {
      filter.status = req.query.status;
    }

    // Text search
    if (req.query.search && req.query.search.trim()) {
      filter.$text = { $search: req.query.search.trim() };
    }

    // Run query and count in parallel with Promise.all
    const [leads, total] = await Promise.all([
      Lead.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Lead.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      message: 'Leads retrieved successfully',
      data: {
        leads,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/leads/analytics — Get count per status
router.get('/analytics', async (req, res, next) => {
  try {
    const analytics = await Lead.aggregate([
      { $match: { owner: req.user._id } },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
        },
      },
    ]);

    // Build a consistent shape with all statuses
    const statuses = ['New', 'Contacted', 'Qualified', 'Lost', 'Won'];
    const counts = {};
    statuses.forEach((s) => {
      counts[s] = 0;
    });
    analytics.forEach((item) => {
      counts[item._id] = item.count;
    });

    const total = Object.values(counts).reduce((sum, c) => sum + c, 0);

    res.status(200).json({
      success: true,
      message: 'Analytics retrieved successfully',
      data: { counts, total },
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/leads/:id — Get a single lead
router.get('/:id', async (req, res, next) => {
  try {
    const lead = await Lead.findOne({
      _id: req.params.id,
      owner: req.user._id,
    });

    if (!lead) {
      return res.status(404).json({
        success: false,
        message: 'Lead not found',
        data: null,
      });
    }

    res.status(200).json({
      success: true,
      message: 'Lead retrieved successfully',
      data: { lead },
    });
  } catch (error) {
    next(error);
  }
});

// PUT /api/leads/:id — Full update a lead
router.put('/:id', updateLeadRules, validate, async (req, res, next) => {
  try {
    const lead = await Lead.findOneAndUpdate(
      { _id: req.params.id, owner: req.user._id },
      req.body,
      { new: true, runValidators: true }
    );

    if (!lead) {
      return res.status(404).json({
        success: false,
        message: 'Lead not found',
        data: null,
      });
    }

    res.status(200).json({
      success: true,
      message: 'Lead updated successfully',
      data: { lead },
    });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/leads/:id/status — Partial update (status only)
router.patch('/:id/status', patchStatusRules, validate, async (req, res, next) => {
  try {
    const lead = await Lead.findOneAndUpdate(
      { _id: req.params.id, owner: req.user._id },
      { status: req.body.status },
      { new: true, runValidators: true }
    );

    if (!lead) {
      return res.status(404).json({
        success: false,
        message: 'Lead not found',
        data: null,
      });
    }

    res.status(200).json({
      success: true,
      message: 'Lead status updated successfully',
      data: { lead },
    });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/leads/:id — Remove a lead
router.delete('/:id', async (req, res, next) => {
  try {
    const lead = await Lead.findOneAndDelete({
      _id: req.params.id,
      owner: req.user._id,
    });

    if (!lead) {
      return res.status(404).json({
        success: false,
        message: 'Lead not found',
        data: null,
      });
    }

    res.status(200).json({
      success: true,
      message: 'Lead deleted successfully',
      data: null,
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
