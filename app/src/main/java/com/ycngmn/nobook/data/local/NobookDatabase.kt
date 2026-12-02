package com.ycngmn.nobook.data.local

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase
import com.ycngmn.nobook.data.local.dao.AccountDao
import com.ycngmn.nobook.data.local.dao.WatchHistoryDao
import com.ycngmn.nobook.data.local.entity.Account
import com.ycngmn.nobook.data.local.entity.WatchHistory

@Database(
    entities = [WatchHistory::class, Account::class],
    version = 2,
    exportSchema = false
)
abstract class NobookDatabase : RoomDatabase() {
    abstract fun watchHistoryDao(): WatchHistoryDao
    abstract fun accountDao(): AccountDao

    companion object {
        @Volatile
        private var INSTANCE: NobookDatabase? = null

        // Watch history became per account; what was already there belongs to the original login.
        private val MIGRATION_1_2 = object : Migration(1, 2) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE watch_history ADD COLUMN accountId INTEGER NOT NULL DEFAULT 0")
            }
        }

        fun getDatabase(context: Context): NobookDatabase {
            return INSTANCE ?: synchronized(this) {
                val instance = Room.databaseBuilder(
                    context.applicationContext,
                    NobookDatabase::class.java,
                    "nobook_database"
                ).addMigrations(MIGRATION_1_2).build()
                INSTANCE = instance
                instance
            }
        }
    }
}
