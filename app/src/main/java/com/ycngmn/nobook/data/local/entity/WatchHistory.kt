package com.ycngmn.nobook.data.local.entity

import androidx.room.ColumnInfo
import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "watch_history")
data class WatchHistory(
    @PrimaryKey(autoGenerate = true)
    val id: Long = 0,
    val url: String,
    val title: String?,
    val thumbnail: String?,
    val watchedAt: Long = System.currentTimeMillis(),
    /** 0 = the original login, with no account active. */
    @ColumnInfo(defaultValue = "0")
    val accountId: Long = 0
)
