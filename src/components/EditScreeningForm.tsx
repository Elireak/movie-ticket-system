'use client';

import { useState } from 'react';
import { Screening, Movie } from '@/types';

interface EditScreeningFormProps {
  screening: Screening;
  movie: Movie | null;
  onSubmit: (id: string, updateData: Partial<Screening>) => void;
  onCancel: () => void;
}

export default function EditScreeningForm({ screening, movie, onSubmit, onCancel }: EditScreeningFormProps) {
  const [formData, setFormData] = useState({
    price: screening.price,
    startTime: new Date(screening.startTime).toISOString().slice(0, 16), // Format for datetime-local input
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    const updateData = {
      price: formData.price,
      startTime: new Date(formData.startTime),
    };

    onSubmit(screening.id, updateData);
  };

  const handlePriceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = parseFloat(e.target.value);
    if (!isNaN(value) && value >= 0) {
      setFormData({ ...formData, price: value });
    }
  };



  return (
    <div className="bg-white rounded-lg shadow-lg p-6">
      <h3 className="text-lg font-semibold mb-4">编辑场次</h3>
      
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-900 mb-1">电影</label>
            <div className="text-gray-900 bg-gray-50 px-3 py-2 rounded border border-gray-200">
              {movie?.title || '未知电影'}
            </div>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-900 mb-1">影厅</label>
            <div className="text-gray-900 bg-gray-50 px-3 py-2 rounded border border-gray-200">
              {screening.screenNumber}号厅
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-900 mb-1">
              价格 (¥)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={formData.price}
              onChange={handlePriceChange}
              required
              className="w-full border border-gray-300 rounded-md px-3 py-2 text-gray-900 focus:ring-red-500 focus:border-red-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-900 mb-1">
              放映时间
            </label>
            <input
              type="datetime-local"
              value={formData.startTime}
              onChange={(e) => setFormData({ ...formData, startTime: e.target.value })}
              required
              className="w-full border border-gray-300 rounded-md px-3 py-2 text-gray-900 focus:ring-red-500 focus:border-red-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-900 mb-1">
              可用座位数
            </label>
            <div className="text-gray-900 bg-gray-50 px-3 py-2 rounded border border-gray-200">
              {screening.availableSeats}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-900 mb-1">
              总座位数
            </label>
            <div className="text-gray-900 bg-gray-50 px-3 py-2 rounded border border-gray-200">
              {screening.totalSeats}
            </div>
          </div>
        </div>

        <div className="flex justify-end space-x-3 pt-4">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 transition-colors"
          >
            取消
          </button>
          <button
            type="submit"
            className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 transition-colors"
          >
            保存修改
          </button>
        </div>
      </form>
    </div>
  );
}