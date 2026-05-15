package com.flowtrack.service;

import com.flowtrack.model.BoardColumn;
import com.flowtrack.model.Task;
import com.flowtrack.repository.BoardColumnRepository;
import com.flowtrack.repository.TaskRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@Transactional
public class BoardColumnService {

    @Autowired
    private BoardColumnRepository columnRepository;

    @Autowired
    private TaskRepository taskRepository;

    public List<BoardColumn> getColumnsByProject(Long projectId) {
        return columnRepository.findByProjectIdOrderByOrderIndexAsc(projectId);
    }

    public BoardColumn addColumn(BoardColumn column) {
        // Set order index to be the last
        List<BoardColumn> existing = columnRepository.findByProjectIdOrderByOrderIndexAsc(column.getProject().getId());
        column.setOrderIndex(existing.size());
        return columnRepository.save(column);
    }

    public void updateColumn(Long id, BoardColumn details) {
        if (details.getName() != null) {
            BoardColumn column = columnRepository.findById(id).orElseThrow();
            column.setName(details.getName());
            if (details.getOrderIndex() != null) {
                column.setOrderIndex(details.getOrderIndex());
            }
            columnRepository.save(column);
        } else if (details.getOrderIndex() != null) {
            columnRepository.updateOrderIndex(id, details.getOrderIndex());
        }
    }

    public void reorderColumns(List<Long> columnIds) {
        for (int i = 0; i < columnIds.size(); i++) {
            columnRepository.updateOrderIndex(columnIds.get(i), i);
        }
    }

    public void deleteColumn(Long id, Long moveTasksToColumnId) {
        BoardColumn column = columnRepository.findById(id).orElseThrow();
        Long projectId = column.getProject().getId();
        
        List<BoardColumn> allColumns = columnRepository.findByProjectIdOrderByOrderIndexAsc(projectId);
        
        if (allColumns.size() <= 1) {
            throw new RuntimeException("Cannot delete the last column of a project.");
        }

        // Handle tasks in the column
        List<Task> tasksInColumn = taskRepository.findByColumnId(id);
        if (!tasksInColumn.isEmpty()) {
            if (moveTasksToColumnId == null) {
                throw new RuntimeException("Column has tasks. Please specify a target column to move them to.");
            }
            
            // Validate target column exists and belongs to the same project
            BoardColumn targetColumn = columnRepository.findById(moveTasksToColumnId).orElseThrow();
            if (!targetColumn.getProject().getId().equals(projectId)) {
                throw new RuntimeException("Target column must belong to the same project.");
            }

            // Move tasks
            for (Task task : tasksInColumn) {
                task.setColumnId(moveTasksToColumnId);
                task.setStatus(targetColumn.getName());
                taskRepository.save(task);
            }
        }

        columnRepository.delete(column);
        
        // Re-order remaining columns
        List<BoardColumn> remaining = columnRepository.findByProjectIdOrderByOrderIndexAsc(projectId);
        for (int i = 0; i < remaining.size(); i++) {
            remaining.get(i).setOrderIndex(i);
            columnRepository.save(remaining.get(i));
        }
    }
}
